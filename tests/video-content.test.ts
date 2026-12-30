import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import * as claims from "../scripts/video/claims.mjs";
import * as slateModule from "../scripts/video/slate.mjs";
import * as scenes from "../scripts/video/scenes/index.mjs";

const ROOT = path.resolve(__dirname, "..");
const { checkAll, checkProduction, checkText, DISCLAIMER } = claims;
const { SLATE, P0_IDS, ASPECTS } = slateModule;
const { PRODUCTIONS } = scenes;
const RENDERS = path.join(ROOT, "docs", "video", "renders");

describe("video slate", () => {
  it("covers the recommended first wave and keeps ids/files unique", () => {
    expect(P0_IDS).toEqual(["M01", "M02", "M12", "M13", "M14", "M18", "M20"]);
    const ids = new Set(SLATE.map((entry: { id: string }) => entry.id));
    const files = new Set(SLATE.map((entry: { file: string }) => entry.file));
    expect(ids.size).toBe(SLATE.length);
    expect(files.size).toBe(SLATE.length);
    for (const entry of SLATE as Array<{
      id: string;
      file: string;
      aspects: string[];
      languages: string[];
      duration: number;
      priority: string;
    }>) {
      expect(entry.file).toMatch(/^PEN(-[A-Z]+)+-\d+$/);
      expect(entry.aspects).toContain("16:9");
      expect(entry.languages).toEqual(["he", "en"]);
      expect(entry.duration).toBeGreaterThanOrEqual(15);
      expect(Object.keys(ASPECTS)).toEqual(expect.arrayContaining(entry.aspects));
    }
  });

  it("matches scene totals to the slate durations", () => {
    for (const production of PRODUCTIONS as Array<{
      id: string;
      scenes: Array<{ seconds: number }>;
    }>) {
      const slate = (SLATE as Array<{ id: string; duration: number }>).find(
        (entry) => entry.id === production.id,
      );
      expect(slate, production.id).toBeTruthy();
      const total = production.scenes.reduce((sum, scene) => sum + scene.seconds, 0);
      expect(total, production.id).toBe(slate!.duration);
    }
  });
});

describe("video claims guardrails", () => {
  it("passes every production and its declared qualifiers", () => {
    expect(checkAll(PRODUCTIONS)).toEqual([]);
  });

  it("rejects the plan's never-use language unless negated", () => {
    expect(checkText("Bank-grade encryption protects every byte.").length).toBeGreaterThan(0);
    expect(checkText("Guaranteed returns every month.").length).toBeGreaterThan(0);
    expect(checkText("We keep your money safe.").length).toBeGreaterThan(0);
    expect(checkText("Your money is insured.").length).toBeGreaterThan(0);
    expect(checkText("Penny is a financial advisor.").length).toBeGreaterThan(0);
    expect(checkText("Anonymous usage statistics help us.").length).toBeGreaterThan(0);
    expect(checkText("ISO 27001 certified and GDPR compliant.").length).toBeGreaterThan(0);
    expect(checkText("Penny is not a financial advisor and does not move money.")).toEqual([]);
    expect(checkText("Penny אינה ייעוץ פיננסי, פנסיוני או מיסויי.")).toEqual([]);
  });

  it("forces a qualifier when a risky topic appears in the script", () => {
    const production = {
      id: "M99",
      duration: 5,
      requiredDisclaimer: false,
      qualifiers: [],
      scenes: [
        {
          id: "x",
          seconds: 5,
          title: { he: "כלי לניהול כספים", en: "AI writes your budget" },
          body: { he: "מקומי.", en: "A PDF statement requires an AI provider." },
        },
      ],
    };
    const problems = checkProduction(production);
    expect(
      problems.some((problem: string) =>
        problem.includes('topic "AI" requires qualifier ai-setup'),
      ),
    ).toBe(true);
    expect(
      problems.some((problem: string) =>
        problem.includes('topic "AI" requires qualifier setup-required'),
      ),
    ).toBe(true);
  });

  it("never includes versioned download URLs, hardcoded installer versions or local URLs", () => {
    const all = JSON.stringify(PRODUCTIONS);
    expect(all).not.toMatch(/releases\/download\//);
    expect(all).not.toMatch(/Penny-Setup-\d/);
    expect(all).not.toMatch(/download-ver|softwareVersion/);
    expect(all).not.toMatch(/localhost|127\.0\.0\.1/);
    expect(claims.STABLE_LINKS.download).toBe(
      "https://github.com/Sergey-Bar/Penny/releases/tag/installer-v1",
    );
  });

  it("includes both badges and the closing disclaimer in both locales", () => {
    expect(claims.BADGE.he).toContain("נתוני הדגמה");
    expect(claims.BADGE.en).toMatch(/demo data/i);
    for (const lang of ["he", "en"] as const) {
      expect(DISCLAIMER[lang].length).toBeGreaterThan(30);
      for (const production of PRODUCTIONS as Array<{
        id: string;
        requiredDisclaimer?: boolean;
        scenes: Array<{ disclaimer?: boolean; footnote?: unknown }>;
      }>) {
        if (production.requiredDisclaimer === false) continue;
        expect(JSON.stringify(production), `${production.id}/${lang}`).toContain(DISCLAIMER[lang]);
        expect(
          production.scenes.some((scene) => scene.disclaimer && scene.footnote),
          `${production.id}/${lang}`,
        ).toBe(true);
      }
    }
  });
});

describe("video source shots and draft renders", () => {
  it("pins the demo shot kit to one release and day and matches file hashes", () => {
    const shotlog = JSON.parse(
      fs.readFileSync(path.join(ROOT, "scripts/video/shots/shotlog.json"), "utf8"),
    );
    expect(shotlog.demo).toBe(true);
    expect(shotlog.day).toBe("2026-12-21");
    expect(shotlog.release).toMatch(/^\d+\.\d+\.\d+$/);
    const he = shotlog.files.filter((file: { lang: string }) => file.lang === "he");
    const en = shotlog.files.filter((file: { lang: string }) => file.lang === "en");
    expect(he.length).toBeGreaterThanOrEqual(16);
    expect(en.length).toBe(he.length);
    for (const file of shotlog.files as Array<{
      lang: string;
      name: string;
      sha256: string;
      route: string;
    }>) {
      expect(file.route.startsWith("/")).toBe(true);
      const full = path.join(ROOT, "scripts/video/shots", file.lang, `${file.name}.webp`);
      expect(fs.existsSync(full), full).toBe(true);
      expect(crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex")).toBe(
        file.sha256,
      );
    }
  });

  it("keeps P0 drafts in pending-approval state and notes missing MP4 fallback honestly", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(RENDERS, "manifest.json"), "utf8"));
    expect(manifest.status).toBe("internal-draft-pending-approval");
    expect(manifest.renders.length).toBeGreaterThanOrEqual(18);
    const present = new Set(
      manifest.renders.map(
        (entry: { id: string; locale: string; aspect: string }) =>
          `${entry.id}/${entry.locale}/${entry.aspect}`,
      ),
    );
    for (const id of P0_IDS as string[]) {
      for (const lang of ["he", "en"])
        expect(present.has(`${id}/${lang}/16:9`), `${id}/${lang}/16:9`).toBe(true);
    }
    for (const id of ["M01", "M20"])
      for (const lang of ["he", "en"])
        expect(present.has(`${id}/${lang}/9:16`), `${id}/${lang}/9:16`).toBe(true);
    for (const entry of manifest.renders as Array<
      Record<string, unknown> & {
        id: string;
        locale: string;
        aspect: string;
        video: string;
        poster: string;
        captions: { vtt: string; srt: string };
        sha256: string;
        approvals: Record<string, string>;
        mp4: string | null;
        mp4Note: string | null;
        qualifiers: string[];
      }
    >) {
      expect(entry.approvals).toEqual({
        G1: "pending",
        G2: "pending",
        G3: "pending",
        G4: "pending",
      });
      expect(
        entry.qualifiers.length,
        `${entry.id}/${entry.locale}/${entry.aspect}`,
      ).toBeGreaterThan(0);
      if (!entry.mp4) expect(entry.mp4Note).toMatch(/H\.264|FFmpeg/);
      for (const rel of [entry.video, entry.poster, entry.captions.vtt, entry.captions.srt]) {
        expect(fs.existsSync(path.join(RENDERS, rel)), rel).toBe(true);
      }
      const videoPath = path.join(RENDERS, entry.video);
      expect(fs.statSync(videoPath).size).toBeGreaterThan(20_000);
      expect(crypto.createHash("sha256").update(fs.readFileSync(videoPath)).digest("hex")).toBe(
        entry.sha256,
      );
    }
  });

  it("writes a claims card for every produced video under docs/video/claims-cards", () => {
    const cards = fs.readdirSync(path.join(ROOT, "docs/video/claims-cards"));
    for (const production of PRODUCTIONS as Array<{ id: string }>) {
      expect(
        cards.some((name) => name.startsWith(`${production.id}-`)),
        production.id,
      ).toBe(true);
    }
    const m01 = fs.readFileSync(
      path.join(ROOT, "docs/video/claims-cards/M01-penny-in-15.md"),
      "utf8",
    );
    expect(m01).toContain(DISCLAIMER.he);
    expect(m01).toContain(DISCLAIMER.en);
    expect(m01).toContain("pending");
    expect(m01).toContain("https://github.com/Sergey-Bar/Penny/releases/tag/installer-v1");
  });
});
