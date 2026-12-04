import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { builtinFinding, shouldScanBuiltin } from "../../scripts/check-anonymity.mjs";

describe("anonymity check without a configured term list", () => {
  it("no longer skips the scan when no hashes are configured", () => {
    const script = fs.readFileSync("scripts/check-anonymity.mjs", "utf8");
    expect(script).not.toContain("scan skipped");
    expect(script).toContain("built-in credential patterns");
  });

  it("detects credential-like strings with the built-in fallback", () => {
    expect(builtinFinding("-----BEGIN RSA PRIVATE KEY-----")).toBe("private key block");
    expect(builtinFinding(`ghp_${"a".repeat(36)}`)).toBe("GitHub token");
    expect(builtinFinding("const password = 'hunter2'")).toBeNull();
  });

  it("skips credential scanning in intentional test fixtures only", () => {
    expect(shouldScanBuiltin("src/server/example.ts")).toBe(true);
    expect(shouldScanBuiltin("docs/security.md")).toBe(true);
    expect(shouldScanBuiltin("tests/privacy.test.ts")).toBe(false);
    expect(shouldScanBuiltin("qa/reports/sbom.cdx.json")).toBe(false);
  });
});
