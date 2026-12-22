import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { buildSnapshot } from "../scripts/site/fetch-github.mjs";

const asset = (name: string, download_count: number) => ({
  name,
  download_count,
  size: 10,
  browser_download_url: `https://github.com/Sergey-Bar/Penny/releases/download/x/${name}`,
});
const releases = [
  {
    tag_name: "v2.0.0-rc.1",
    prerelease: true,
    draft: false,
    assets: [asset("Penny-Setup-2.0.0-rc.1.exe", 5)],
  },
  {
    tag_name: "v1.2.0",
    prerelease: false,
    draft: false,
    assets: [
      asset("Penny-Setup-1.2.0.exe", 7),
      asset("Penny-1.2.0-arm64.dmg", 3),
      asset("latest.yml", 900),
    ],
  },
];
const people = [
  {
    login: "dana",
    type: "User",
    contributions: 4,
    avatar_url: "https://avatars.githubusercontent.com/u/1",
  },
  {
    login: "Claude",
    type: "User",
    contributions: 9,
    avatar_url: "https://avatars.githubusercontent.com/u/2",
  },
  {
    login: "dependabot[bot]",
    type: "Bot",
    contributions: 30,
    avatar_url: "https://avatars.githubusercontent.com/u/3",
  },
];

describe("the site's GitHub snapshot", () => {
  it("takes the latest published release, installer downloads only, and people only", () => {
    const snapshot = buildSnapshot({ stargazers_count: 12 }, releases, people, new Date(0));
    expect(snapshot.stars).toBe(12);
    expect(snapshot.latest.tag_name).toBe("v1.2.0");
    expect(snapshot.downloads).toBe(15);
    expect(snapshot.contributors).toEqual([
      { login: "dana", avatar: "https://avatars.githubusercontent.com/u/1", count: 4 },
    ]);
    expect(snapshot.generatedAt).toBe("1970-01-01T00:00:00.000Z");
  });

  it("refuses an answer it cannot use, so the last snapshot stays", () => {
    expect(() => buildSnapshot({}, releases, people)).toThrow();
    expect(() => buildSnapshot({ stargazers_count: 1 }, [], people)).toThrow();
    expect(() => buildSnapshot({ stargazers_count: 1 }, releases, [])).toThrow();
  });

  it("is committed with a release the download links can use", () => {
    const snapshot = JSON.parse(readFileSync("website/assets/github.json", "utf8"));
    const version = String(snapshot.latest.tag_name).replace(/^v/, "");
    const names = snapshot.latest.assets.map((a: { name: string }) => a.name);
    expect(names).toContain(`Penny-Setup-${version}.exe`);
    expect(names).toContain(`Penny-${version}-arm64.dmg`);
    expect(snapshot.contributors.length).toBeGreaterThan(0);
  });

  it("leaves no script on the site that calls GitHub's API", () => {
    const scripts = ["website", "website/assets"].flatMap((dir) =>
      readdirSync(dir)
        .filter((file) => file.endsWith(".js"))
        .map((file) => path.join(dir, file)),
    );
    expect(scripts.length).toBeGreaterThan(5);
    for (const file of scripts)
      expect(readFileSync(file, "utf8"), file).not.toContain("api.github.com");
  });
});
