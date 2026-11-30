import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Context } from "probot";

export interface ClonedRepo {
  path: string;
  cleanup: () => void;
}

/**
 * Clone a repository to a temporary directory
 */
export async function cloneRepository(
  context: Context<"pull_request.opened">,
): Promise<ClonedRepo> {
  const { repository, pull_request } = context.payload;
  const logger = context.log;

  // Fork heads live in another repository, so cloning the base repo on that
  // branch would fail obscurely. Pilot scope: refuse clearly, before any
  // temp dir or token is created. A null head.repo is a deleted fork.
  const headRepo = pull_request.head.repo;
  if (!headRepo || headRepo.full_name !== repository.full_name) {
    throw new Error(
      "Pull requests from forks are not supported yet. Open the pull request from a branch in the same repository.",
    );
  }

  const tempDir = mkdtempSync(join(tmpdir(), "dxgen-"));
  logger.info(`[Clone] Cloning ${repository.full_name} to ${tempDir}`);

  let token = "";
  try {
    ({ token } = (await context.octokit.auth({
      type: "installation",
    })) as { token: string });

    // The token travels only in the child's environment (git's
    // GIT_CONFIG_* mechanism), never in argv: Node puts argv in the
    // message of a failed execFileSync, and argv is visible in `ps`.
    const basic = Buffer.from(`x-access-token:${token}`).toString("base64");
    execFileSync(
      "git",
      [
        "clone",
        "--depth=1",
        "--branch",
        pull_request.head.ref,
        "--",
        repository.clone_url,
        tempDir,
      ],
      {
        stdio: "pipe",
        timeout: 60000, // 60 second timeout
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: "0",
          GIT_CONFIG_COUNT: "1",
          GIT_CONFIG_KEY_0: "http.extraHeader",
          GIT_CONFIG_VALUE_0: `Authorization: Basic ${basic}`,
        },
      },
    );

    logger.info(
      `[Clone] Repository ${repository.full_name} cloned successfully`,
    );
    logger.info(`[Clone] Cloned path: ${tempDir}`);

    return {
      path: tempDir,
      cleanup: () => {
        try {
          rmSync(tempDir, { recursive: true, force: true });
          logger.info(`Cleaned up temporary directory: ${tempDir}`);
        } catch (error) {
          logger.error(
            { err: error },
            `Failed to cleanup directory ${tempDir}`,
          );
        }
      },
    };
  } catch (error) {
    // Cleanup on error
    try {
      rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
    // Scrub defensively: git stderr or a future change must not be able to
    // carry the token (raw or base64 form) into logs or PR comments.
    let message = (error as Error).message;
    if (token) {
      const basic = Buffer.from(`x-access-token:${token}`).toString("base64");
      message = message.replaceAll(token, "***").replaceAll(basic, "***");
    }
    throw new Error(`Failed to clone repository: ${message}`);
  }
}
