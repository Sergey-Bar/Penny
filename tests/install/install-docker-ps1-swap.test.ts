import { describe, expect, it } from "vitest";
import fs from "node:fs";

const script = fs.readFileSync("install-docker.ps1", "utf8");

describe("install-docker.ps1 stages the release before replacing code", () => {
  it("returns instead of guessing when the latest release cannot be found", () => {
    expect(script).toMatch(/if \(-not \$latest\) \{[\s\S]*?\breturn\b/);
    expect(script).toContain("Could not reach GitHub to find the newest release.");
  });

  it("downloads into a temporary staging folder", () => {
    expect(script).toMatch(/\$stage = Join-Path \(\[IO\.Path\]::GetTempPath\(\)\)/);
    expect(script).toContain('Copy-Item (Join-Path $src.FullName "*") $stage');
    expect(script).toContain('Set-Content (Join-Path $stage ".penny-version") $tag');
  });

  it("builds the staged tree before touching the installed code", () => {
    const build = script.indexOf("docker compose build | Out-Host");
    const cleanup = script.indexOf("Get-ChildItem $dir -Force | Where-Object");
    expect(build).toBeGreaterThan(-1);
    expect(cleanup).toBeGreaterThan(-1);
    expect(build).toBeLessThan(cleanup);
    expect(script).toContain("The installed version was not changed.");
  });
});
