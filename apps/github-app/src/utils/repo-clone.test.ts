import { existsSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const execFileSync = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", () => ({ execFileSync }));

import { cloneRepository } from "./repo-clone";

const TOKEN = "ghs_SECRETTOKEN123";
const B64 = Buffer.from(`x-access-token:${TOKEN}`).toString("base64");

function makeContext(overrides: { ref?: string; headRepo?: unknown } = {}) {
  const log = { info: vi.fn(), error: vi.fn() };
  const context = {
    log,
    octokit: { auth: vi.fn().mockResolvedValue({ token: TOKEN }) },
    payload: {
      repository: {
        full_name: "o/r",
        clone_url: "https://github.com/o/r.git",
      },
      pull_request: {
        head: {
          ref: overrides.ref ?? "feat/x",
          repo:
            "headRepo" in overrides ? overrides.headRepo : { full_name: "o/r" },
        },
      },
    },
  };
  // biome-ignore lint/suspicious/noExplicitAny: minimal probot context stub
  return { context: context as any, log };
}

beforeEach(() => execFileSync.mockReset());

describe("cloneRepository", () => {
  it("passes branch and paths as argv without a shell and keeps the token out of argv", async () => {
    execFileSync.mockReturnValue(Buffer.from(""));
    const { context } = makeContext({ ref: "x; rm -rf / $(id)" });
    const repo = await cloneRepository(context);
    const [cmd, args, opts] = execFileSync.mock.calls[0];
    expect(cmd).toBe("git");
    expect(args).toEqual([
      "clone",
      "--depth=1",
      "--branch",
      "x; rm -rf / $(id)",
      "--",
      "https://github.com/o/r.git",
      repo.path,
    ]);
    expect(JSON.stringify(args)).not.toContain(TOKEN);
    expect(opts.timeout).toBe(60000);
    expect(opts.env.GIT_CONFIG_VALUE_0).toContain(B64);
    repo.cleanup();
    expect(existsSync(repo.path)).toBe(false);
  });

  it("rejects fork PRs and deleted forks before any token or clone", async () => {
    for (const headRepo of [{ full_name: "evil/r" }, null]) {
      const { context } = makeContext({ headRepo });
      await expect(cloneRepository(context)).rejects.toThrow(
        /forks are not supported/,
      );
      expect(context.octokit.auth).not.toHaveBeenCalled();
    }
    expect(execFileSync).not.toHaveBeenCalled();
  });

  it("removes the temp dir and never leaks the token when clone fails", async () => {
    let tempDir = "";
    execFileSync.mockImplementation((cmd: string, args: string[]) => {
      // Vitest itself may call the mocked module; only react to our git call.
      if (cmd !== "git") return Buffer.from("");
      tempDir = args[args.length - 1];
      // Simulate git/Node echoing the token in raw and base64 form.
      throw new Error(`fatal: auth ${TOKEN} header ${B64} failed`);
    });
    const { context, log } = makeContext();
    const err = await cloneRepository(context).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    const message = (err as Error).message;
    expect(message).toContain("Failed to clone repository");
    expect(message).not.toContain(TOKEN);
    expect(message).not.toContain(B64);
    expect(JSON.stringify(log.info.mock.calls)).not.toContain(TOKEN);
    expect(existsSync(tempDir)).toBe(false);
  });

  it("scopes the auth header to the clone origin and disables redirects", async () => {
    execFileSync.mockReturnValue(Buffer.from(""));
    const { context } = makeContext();
    await cloneRepository(context);
    const env = execFileSync.mock.calls[0][2].env;
    expect(env.GIT_CONFIG_KEY_0).toBe("http.https://github.com/.extraHeader");
    expect(env.GIT_CONFIG_KEY_1).toBe("http.followRedirects");
    expect(env.GIT_CONFIG_VALUE_1).toBe("false");
    expect(env.GIT_CONFIG_COUNT).toBe("2");
  });

  it("refuses a non-https clone url before creating a temp dir or token", async () => {
    const { context } = makeContext();
    context.payload.repository.clone_url = "http://github.com/o/r.git";
    await expect(cloneRepository(context)).rejects.toThrow(/not https/);
    expect(context.octokit.auth).not.toHaveBeenCalled();
  });

  it("gives git only an allowlisted environment, not app secrets", async () => {
    execFileSync.mockReturnValue(Buffer.from(""));
    vi.stubEnv("PRIVATE_KEY", "pk-secret");
    vi.stubEnv("OPENAI_API_KEY", "sk-secret");
    vi.stubEnv("PATH", "/usr/bin");
    const { context } = makeContext();
    await cloneRepository(context);
    vi.unstubAllEnvs();
    const env = execFileSync.mock.calls[0][2].env;
    expect(JSON.stringify(env)).not.toContain("pk-secret");
    expect(JSON.stringify(env)).not.toContain("sk-secret");
    expect(env.PATH).toBe("/usr/bin");
  });

  it("throws a publishable message; detail only goes to the server log", async () => {
    const evil = "x`\n```\n[click](http://evil)";
    execFileSync.mockImplementation((cmd: string) => {
      if (cmd !== "git") return Buffer.from("");
      throw new Error(
        `Command failed: git clone --branch ${evil} /tmp/dxgen-abc`,
      );
    });
    const { context, log } = makeContext({ ref: evil });
    const err = (await cloneRepository(context).catch(
      (e: Error) => e,
    )) as Error;
    expect(err.message).not.toContain("evil");
    expect(err.message).not.toContain("`");
    expect(err.message).not.toContain("/tmp");
    expect(JSON.stringify(log.error.mock.calls)).toContain("/tmp/dxgen-abc");
  });
});
