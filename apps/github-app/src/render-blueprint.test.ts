import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Probot defaults to /api/github/webhooks; the App is pointed at "/", and
// start-server.ts (dev) sets "/" too. Prod must agree or every webhook 404s.
describe("render.yaml", () => {
  it("sets WEBHOOK_PATH to / as a fixed value", () => {
    const yaml = readFileSync(
      new URL("../../../render.yaml", import.meta.url),
      "utf8",
    );
    expect(yaml).toMatch(/- key: WEBHOOK_PATH\n\s+value: \/\n/);
  });
});
