import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Context } from "probot";

export interface ClonedRepo {
  path: string;
  cleanup: () => void;
}

// Only what git needs to run and reach the network. Passing all of
// process.env would hand the app's private key and API keys to git and to
// every helper git spawns.
const GIT_ENV_ALLOWLIST = [
  "PATH",
  "HOME",
  "LANG",
  "TMPDIR",
  "SSL_CERT_FILE",
  "SSL_CERT_DIR",
  "HTTPS_PROXY",
  "https_proxy",
  "NO_PROXY",
  "no_proxy",
];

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

  // The credential header is scoped to this origin, so it must be https.
  const cloneUrl = new URL(repository.clone_url);
  if (cloneUrl.protocol !== "https:") {
    throw new Error("Refusing to clone: repository URL is not https.");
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
          ...Object.fromEntries(
            GIT_ENV_ALLOWLIST.filter((k) => process.env[k] !== undefined).map(
              (k) => [k, process.env[k]],
            ),
          ),
          GIT_TERMINAL_PROMPT: "0",
          GIT_CONFIG_COUNT: "2",
          // Scoped to the clone origin so the header is never sent to any
          // other host, even if one is contacted.
          GIT_CONFIG_KEY_0: `http.${cloneUrl.origin}/.extraHeader`,
          GIT_CONFIG_VALUE_0: `Authorization: Basic ${basic}`,
          // git follows a redirect on the first request by default; a
          // redirect must fail instead of moving the request elsewhere.
          GIT_CONFIG_KEY_1: "http.followRedirects",
          GIT_CONFIG_VALUE_1: "false",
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
    // Full detail (scrubbed of the token) stays in server logs only. The
    // thrown message is published as a PR comment, and Node's message holds
    // the attacker-chosen branch name, server paths and the clone URL.
    let detail = (error as Error).message;
    if (token) {
      const basic = Buffer.from(`x-access-token:${token}`).toString("base64");
      detail = detail.replaceAll(token, "***").replaceAll(basic, "***");
    }
    logger.error(`[Clone] git clone failed: ${detail}`);
    const timedOut = (error as NodeJS.ErrnoException).code === "ETIMEDOUT";
    throw new Error(
      timedOut
        ? "Failed to clone repository: timed out after 60 seconds."
        : "Failed to clone repository. See the server logs for details.",
    );
  }
}
