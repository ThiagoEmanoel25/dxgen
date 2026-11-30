import { describe, expect, it } from "vitest";
import {
  formatErrorCheckSummary,
  formatErrorComment,
  formatSummaryComment,
} from "./comment-formatter";
import type { PRContext } from "./pr-context";

const ctx = (title: string, modifiedFiles: string[] = []) =>
  ({ title, modifiedFiles }) as unknown as PRContext;

describe("comment formatting of untrusted text", () => {
  it("error message cannot escape its code fence", () => {
    const msg = "boom\n```\n# INJECTED\n[x](http://evil)\n````\n`````````";
    const lines = formatErrorComment(new Error(msg), ctx("t")).split("\n");
    const longest = Math.max(...(msg.match(/`+/g) ?? []).map((r) => r.length));
    // Real fences are the all-backtick lines longer than anything in the message.
    const fences = lines
      .map((l, i) => (/^`+$/.test(l) && l.length > longest ? i : -1))
      .filter((i) => i >= 0);
    expect(fences).toHaveLength(2);
    expect(lines[fences[1]]).toBe(lines[fences[0]]);
    expect(lines.slice(fences[0] + 1, fences[1]).join("\n")).toBe(msg);
  });

  it("PR title is neutralised in both comment types", () => {
    const title = "a**\n# H\n[l](http://evil) <img src=x> @octocat `c`";
    for (const out of [
      formatErrorComment(new Error("e"), ctx(title)),
      formatSummaryComment("s", ctx(title)),
    ]) {
      const line = out.split("\n").find((l) => l.startsWith("Pull Request:"));
      expect(out).not.toContain("\n# H");
      // With escaped characters removed, no live markdown syntax remains
      // (the surrounding ** are ours, hence they are excluded).
      const body = (line ?? "").replace(/^Pull Request: \*\*|\*\*$/g, "");
      expect(body.replace(/\\./g, "")).not.toMatch(/[`*<>[\]()#]/);
      expect(body).not.toContain("@octocat");
    }
  });

  it("file names cannot break out of their inline code span", () => {
    const out = formatSummaryComment("s", ctx("t", ["a`b`**c"]));
    expect(out).toContain("- `` a`b`**c ``");
  });
});

describe("check run summary of untrusted text", () => {
  it("error message cannot escape its code fence", () => {
    const msg =
      "ENOENT: [click here](https://evil.example)\n</details>\n````\n# X";
    const lines = formatErrorCheckSummary(new Error(msg)).split("\n");
    const fence = lines[0];
    expect(fence).toMatch(/^`{5,}$/);
    expect(lines.at(-1)).toBe(fence);
    expect(lines.slice(1, -1).join("\n")).toBe(msg);
  });
});
