import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { __resetEnvLoaded, loadEnv } from "./env";

const TRACING_VARS = [
  "LANGSMITH_TRACING",
  "LANGSMITH_TRACING_V2",
  "LANGCHAIN_TRACING",
  "LANGCHAIN_TRACING_V2",
];

afterEach(() => {
  for (const name of [
    ...TRACING_VARS,
    "DXGEN_TRACE",
    "DXGEN_TEST_CREDENTIAL",
    "DXGEN_TEST_UNRELATED",
  ]) {
    delete process.env[name];
  }
  __resetEnvLoaded();
});

describe("tracing is off unless asked for", () => {
  it("clears every tracing flag a .env may have set", () => {
    for (const name of TRACING_VARS) {
      process.env[name] = "true";
    }

    loadEnv();

    // Left on, langsmith reports failures through console.warn and each one
    // repaints the progress UI.
    for (const name of TRACING_VARS) {
      expect(process.env[name]).toBeUndefined();
    }
  });

  it("keeps tracing when DXGEN_TRACE=1", () => {
    process.env.DXGEN_TRACE = "1";
    process.env.LANGSMITH_TRACING = "true";

    loadEnv();

    expect(process.env.LANGSMITH_TRACING).toBe("true");
  });
});

describe("a nearby .env does not hide the one with the credentials", () => {
  it("keeps reading further candidates after the first file is found", () => {
    // cwd/../.env exists but holds something unrelated; cwd/../../.env holds
    // the credential. Stopping at the first match left the app unconfigured.
    const root = mkdtempSync(join(tmpdir(), "dxgen-env-"));
    const middle = join(root, "middle");
    const leaf = join(middle, "leaf");
    mkdirSync(leaf, { recursive: true });
    writeFileSync(join(root, ".env"), "DXGEN_TEST_CREDENTIAL=found\n");
    writeFileSync(join(middle, ".env"), "DXGEN_TEST_UNRELATED=1\n");

    const cwd = process.cwd();
    try {
      process.chdir(leaf);
      loadEnv();
    } finally {
      process.chdir(cwd);
    }

    expect(process.env.DXGEN_TEST_UNRELATED).toBe("1");
    expect(process.env.DXGEN_TEST_CREDENTIAL).toBe("found");
  });
});
