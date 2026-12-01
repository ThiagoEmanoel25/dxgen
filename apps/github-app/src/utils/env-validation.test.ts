import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { requireValidEnvironment, validateEnvironment } from "./env-validation";

const validDirectEnv = {
  APP_ID: "12345",
  PRIVATE_KEY:
    "-----BEGIN RSA PRIVATE KEY-----\nfake\n-----END RSA PRIVATE KEY-----",
  WEBHOOK_SECRET: "secret",
  OPENAI_API_KEY: "sk-fake",
  PINECONE_API_KEY: "pc-fake",
  SUPABASE_URL: "",
  GITHUB_APP_SERVICE_TOKEN: "",
};

beforeEach(() => {
  for (const [key, value] of Object.entries(validDirectEnv)) {
    vi.stubEnv(key, value);
  }
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("environment validation", () => {
  it("accepts a valid direct-mode environment", () => {
    expect(validateEnvironment()).toMatchObject({ valid: true, errors: [] });
    expect(() => requireValidEnvironment()).not.toThrow();
  });

  it("rejects a missing APP_ID and throws", () => {
    vi.stubEnv("APP_ID", "");
    expect(validateEnvironment().errors).toContain("APP_ID is required");
    expect(() => requireValidEnvironment()).toThrow(
      "Invalid environment configuration",
    );
  });

  it("rejects a non-numeric APP_ID", () => {
    vi.stubEnv("APP_ID", "abc");
    expect(validateEnvironment().errors).toContain("APP_ID must be a number");
  });

  it("points at Render, not Railway, in the failure hint", () => {
    vi.stubEnv("WEBHOOK_SECRET", "");
    expect(() => requireValidEnvironment()).toThrow();
    const printed = vi.mocked(console.error).mock.calls.flat().join("\n");
    expect(printed).toContain("Render");
    expect(printed).not.toContain("Railway");
  });
});
