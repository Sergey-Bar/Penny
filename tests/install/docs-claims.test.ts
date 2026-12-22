import { describe, expect, it } from "vitest";
import fs from "node:fs";

const read = (file: string) => fs.readFileSync(file, "utf8");

const noSignatureClaim = [
  "README.md",
  "README.en.md",
  "website/install.html",
  "website/en/install.html",
  "website/index.html",
  "website/en/index.html",
  "website/compare.html",
  "website/en/compare.html",
  "website/feature-privacy-security.html",
  "website/en/feature-privacy-security.html",
  "scripts/site/content/features-1.mjs",
  "scripts/site/content/compare-sections.he.partial",
  "scripts/site/content/compare-sections.en.partial",
];

describe("docs match what the defaults actually do", () => {
  it.each(noSignatureClaim)("%s does not claim the installer is signed or verified", (file) => {
    const text = read(file);
    for (const claim of [
      "Authenticode",
      "מאמת חתימה",
      "מאמתת חתימה",
      "verifies a signed checksum",
      "verifies the signature and checksum",
      "Windows verifies the signature",
    ]) {
      expect(text, `${file} contains: ${claim}`).not.toContain(claim);
    }
  });

  it("the READMEs name the public market data and the phone-access exception", () => {
    const he = read("README.md");
    const en = read("README.en.md");
    expect(en).toContain("public market data");
    expect(en).not.toContain("The only thing on by default is an update check");
    expect(en).toMatch(/unless you turn on phone access/);
    expect(he).toContain("נתוני שוק ציבוריים");
    expect(he).toMatch(/גישה מהטלפון/);
    expect(read("docs/security.md")).toContain("## 12b. Public market data");
  });

  it("the site does not hardcode a migration count that goes stale", () => {
    expect(read("website/index.html")).not.toContain("94 מיגרציות");
    expect(read("website/en/index.html")).not.toContain("94 numbered migrations");
  });

  it("install pages describe the Mac DMG as unverified instead of the easiest option", () => {
    const he = read("website/install.html");
    const en = read("website/en/install.html");
    const ru = read("website/ru/install.html");
    expect(en).toContain("Mac<small>Not yet verified</small>");
    expect(en).toContain("The DMG is unsigned and has not been tested on a real Mac yet.");
    expect(en).not.toContain("Windows and Mac need no terminal");
    expect(he).toContain("Mac<small>טרם אומת</small>");
    expect(he).toContain("קובץ ה-DMG אינו חתום וטרם נבדק על Mac אמיתי");
    expect(ru).toContain("<small>Еще не проверено</small>");
    expect(ru).not.toContain("Мак<small>Самый простой</small>");
  });

  it("calculator hubs say how many calculators are available", () => {
    expect(read("website/calculators.html")).toContain("36 זמינים כאן");
    expect(read("website/en/calculators.html")).toContain("36 available");
    expect(read("website/ru/calculators.html")).toContain("36 доступно");
  });
});

describe("docs workflow keeps the generated site in sync", () => {
  const workflow = read(".github/workflows/docs.yml");

  it("rebuilds the site and fails on a drift", () => {
    expect(workflow).toContain("npm run site:build");
    expect(workflow).toContain("git diff --exit-code -- website");
  });

  it("watches the content that generates the pages", () => {
    expect(workflow).toContain("scripts/site/**");
  });

  it("checks pull requests without publishing them", () => {
    expect(workflow).toContain("pull_request:");
    expect(workflow).toContain("github.event_name != 'pull_request'");
  });
});
