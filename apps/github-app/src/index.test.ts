import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The handler pulls in @repo/ai (puppeteer etc.); the wiring under test does not need it.
vi.mock("./handlers/pr-opened.handler", () => ({ handlePROpened: vi.fn() }));

import appFn from "./index";

// Only the surface src/index.ts touches: log.* and on().
const fakeApp = () =>
  ({
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    on: vi.fn(),
  }) as unknown as Parameters<typeof appFn>[0];

beforeEach(() => {
  vi.stubEnv("APP_ID", "12345");
  vi.stubEnv("PRIVATE_KEY", "-----BEGIN RSA PRIVATE KEY-----\nx");
  vi.stubEnv("WEBHOOK_SECRET", "secret");
  vi.stubEnv("OPENAI_API_KEY", "sk-fake");
  vi.stubEnv("PINECONE_API_KEY", "pc-fake");
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("GITHUB_APP_SERVICE_TOKEN", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("app startup wiring", () => {
  it("registers handlers with a valid environment", () => {
    const app = fakeApp();
    expect(() => appFn(app)).not.toThrow();
    expect(app.on).toHaveBeenCalled();
  });

  it("throws before registering handlers when the environment is invalid", () => {
    vi.stubEnv("WEBHOOK_SECRET", "");
    const app = fakeApp();
    expect(() => appFn(app)).toThrow("Invalid environment configuration");
    expect(app.on).not.toHaveBeenCalled();
  });
});
