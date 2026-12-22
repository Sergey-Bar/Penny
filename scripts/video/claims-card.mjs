#!/usr/bin/env node
// Generates the one-page claims card for every production in docs/video/claims-cards.
// Run after changing scene text or qualifiers: node scripts/video/claims-card.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BADGE,
  DISCLAIMER,
  MANDATORY_QUALIFIERS,
  STABLE_LINKS,
  checkProduction,
} from "./claims.mjs";
import { SLATE } from "./slate.mjs";
import { PRODUCTIONS } from "./scenes/index.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "docs", "video", "claims-cards");
fs.mkdirSync(OUT, { recursive: true });

const pick = (value, lang) =>
  value == null ? "" : typeof value === "string" ? value : (value[lang] ?? "");

for (const production of PRODUCTIONS) {
  const problems = checkProduction(production);
  if (problems.length)
    throw new Error(`${production.id} failed claims check:\n${problems.join("\n")}`);
  const slate = SLATE.find((entry) => entry.id === production.id);
  const shots = [
    ...new Set(
      production.scenes.flatMap((scene) => {
        const v = scene.visual ?? {};
        if (v.kind === "shot" || v.kind === "end") return v.shot ? [v.shot] : [];
        if (v.kind === "duo") return v.shots ?? [];
        return [];
      }),
    ),
  ];
  const lines = [];
  lines.push(`# ${production.id} — ${slate.title.he} / ${slate.title.en}`);
  lines.push("");
  lines.push(`- **File stem:** \`${slate.file}\``);
  lines.push(`- **Slug:** \`${slate.slug}\``);
  lines.push(`- **Priority / phase:** ${slate.priority} / ${slate.phase}`);
  lines.push(
    `- **Length:** ${production.scenes.reduce((sum, s) => sum + s.seconds, 0)} seconds, ${slate.aspects.join(", ")}`,
  );
  lines.push(`- **Languages:** ${slate.languages.join(", ")}`);
  lines.push(`- **Voice:** ${slate.voice}`);
  lines.push(`- **Role:** ${slate.role}`);
  lines.push(
    `- **Status:** internal draft, pending G1–G4 approvals (see [approvals.md](../approvals.md))`,
  );
  lines.push("");
  lines.push("## Claims the video is allowed to make");
  lines.push("");
  lines.push(
    "Only what the product and the plan's source material support. No number, URL or behaviour is invented here.",
  );
  lines.push("");
  for (const scene of production.scenes) {
    lines.push(`### ${scene.seconds}s — ${pick(scene.title, "en") || scene.id}`);
    lines.push("");
    lines.push(
      `- **On screen (he):** ${pick(scene.title, "he")}${scene.body ? ` — ${Array.isArray(scene.body) ? scene.body.map((b) => pick(b, "he")).join(" ") : pick(scene.body, "he")}` : ""}`,
    );
    lines.push(
      `- **On screen (en):** ${pick(scene.title, "en")}${scene.body ? ` — ${Array.isArray(scene.body) ? scene.body.map((b) => pick(b, "en")).join(" ") : pick(scene.body, "en")}` : ""}`,
    );
    lines.push(`- **Caption (he):** ${pick(scene.caption ?? scene.title, "he")}`);
    lines.push(`- **Caption (en):** ${pick(scene.caption ?? scene.title, "en")}`);
    lines.push(
      `- **Visual:** ${scene.visual?.kind ?? "card"}${scene.visual?.shot ? ` (${scene.visual.shot})` : ""}${scene.visual?.shots ? ` (${scene.visual.shots.join(" + ")})` : ""}${scene.badge ? " — demo badge on screen" : ""}`,
    );
    lines.push("");
  }
  lines.push("## Mandatory qualifiers");
  lines.push("");
  for (const key of production.qualifiers ?? []) {
    const qualifier = MANDATORY_QUALIFIERS[key];
    lines.push(`- **${key}:** ${qualifier?.label ?? "unknown"}`);
  }
  lines.push(`- **Demo badge (he):** ${BADGE.he}`);
  lines.push(`- **Demo badge (en):** ${BADGE.en}`);
  lines.push(`- **Disclaimer (he):** ${DISCLAIMER.he}`);
  lines.push(`- **Disclaimer (en):** ${DISCLAIMER.en}`);
  lines.push("");
  lines.push("## Sources and demo data");
  lines.push("");
  lines.push(
    "- Product UI screens come from the public demo household only, pinned by `scripts/video/shots/shotlog.json`.",
  );
  lines.push(
    `- UI shots used: ${shots.length ? shots.map((shot) => `\`${shot}\``).join(", ") : "none (typographic only)"}.`,
  );
  lines.push(
    "- Copy sources: the video content plan, the product UI strings in `src/i18n/messages`, and the repository docs it cites.",
  );
  lines.push(
    "- Never-use list: checked automatically by `scripts/video/claims.mjs` and `npm run video:check`.",
  );
  lines.push("");
  lines.push("## Stable links");
  lines.push("");
  lines.push(`- **Demo:** ${STABLE_LINKS.demo}`);
  lines.push(`- **Download:** ${STABLE_LINKS.download}`);
  lines.push(`- **Site:** ${STABLE_LINKS.site}`);
  lines.push("");
  lines.push("## Approval");
  lines.push("");
  lines.push("| Gate | Requirement | State |");
  lines.push("| --- | --- | --- |");
  lines.push("| G1 | Script, storyboard and super list approved before capture | pending |");
  lines.push("| G2 | R2 sign-off against this card before any public video | pending |");
  lines.push("| G3 | Captions, contrast, 16:9 and 9:16 safe areas checked | pending |");
  lines.push(
    "| G4 | Final render pass: sound, caption sync, on-screen badges, disclaimer and stable links | pending |",
  );
  lines.push("");
  fs.writeFileSync(path.join(OUT, `${production.id}-${slate.slug}.md`), `${lines.join("\n")}`);
  console.log(`claims card: ${production.id}`);
}
