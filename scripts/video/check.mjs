#!/usr/bin/env node
// Verifies the video studio data, claims gate, shot kit and draft renders.
//   node scripts/video/check.mjs            structural + claims + render manifest consistency
//   node scripts/video/check.mjs --renders  also require the P0 draft renders (he + en)
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BADGE, DISCLAIMER, STABLE_LINKS, checkAll } from "./claims.mjs";
import { P0_IDS, RENDER_IDS, SLATE, slugOf, fileOf } from "./slate.mjs";
import { PRODUCTIONS } from "./scenes/index.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SHOTS = path.join(ROOT, "scripts", "video", "shots");
const RENDERS = path.join(ROOT, "docs", "video", "renders");
const requireRenders = process.argv.includes("--renders");
const problems = [];
const fail = (message) => problems.push(message);

if (checkAll(PRODUCTIONS).length)
  for (const issue of checkAll(PRODUCTIONS)) fail(`claims: ${issue}`);

const ids = new Set();
for (const production of PRODUCTIONS) {
  if (ids.has(production.id)) fail(`duplicate production id ${production.id}`);
  ids.add(production.id);
  const slate = SLATE.find((entry) => entry.id === production.id);
  if (!slate) {
    fail(`${production.id}: missing from slate`);
    continue;
  }
  if (slate.file !== fileOf(production.id) || slate.slug !== slugOf(production.id))
    fail(`${production.id}: slate file/slug mismatch`);
  const total = production.scenes.reduce((sum, scene) => sum + scene.seconds, 0);
  if (total !== slate.duration)
    fail(`${production.id}: scenes total ${total}s, slate says ${slate.duration}s`);

  for (const scene of production.scenes) {
    const v = scene.visual ?? {};
    const shots = [];
    if (v.kind === "shot" || v.kind === "end") {
      if (v.shot) shots.push(v.shot);
    } else if (v.kind === "duo") shots.push(...(v.shots ?? []));
    for (const shot of shots)
      for (const lang of ["he", "en"])
        if (!fs.existsSync(path.join(SHOTS, lang, `${shot}.webp`)))
          fail(`${production.id}: missing source shot ${lang}/${shot}.webp`);
  }

  const json = JSON.stringify(production);
  if (/releases\/download\//.test(json)) fail(`${production.id}: versioned release download URL`);
  if (/Penny-Setup-\d/.test(json)) fail(`${production.id}: hardcoded versioned installer name`);
  if (/download-ver|softwareVersion/.test(json))
    fail(`${production.id}: hardcoded version attribute`);
  if (/localhost|127\.0\.0\.1/.test(json)) fail(`${production.id}: local URL in public copy`);
  for (const lang of ["he", "en"]) {
    if ((production.qualifiers ?? []).includes("demo-data") && !BADGE[lang])
      fail(`${production.id}: missing demo badge for ${lang}`);
    if (
      production.requiredDisclaimer !== false &&
      !JSON.stringify(production).includes(DISCLAIMER[lang])
    )
      fail(`${production.id}: disclaimer for ${lang} not visible in a scene`);
  }
}

for (const id of P0_IDS) if (id === undefined) fail("slate has no P0 ids");
for (const id of RENDER_IDS) {
  if (!PRODUCTIONS.some((production) => production.id === id))
    fail(`renderable slate entry ${id} has no scene data`);
}
if (STABLE_LINKS.download !== "https://github.com/Sergey-Bar/Penny/releases/latest")
  fail("download link is not the GitHub releases latest URL");
if (!/^https:\/\/penny-demo-wdzc\.onrender\.com\/$/.test(STABLE_LINKS.demo))
  fail("demo link changed; update the plan and checks together");
for (const value of Object.values(STABLE_LINKS))
  if (/localhost|127\.0\.0\.1|releases\/download\//.test(value)) fail(`unstable link: ${value}`);

const shotLogPath = path.join(SHOTS, "shotlog.json");
if (!fs.existsSync(shotLogPath)) {
  fail("missing scripts/video/shots/shotlog.json (run video:capture)");
} else {
  const shotLog = JSON.parse(fs.readFileSync(shotLogPath, "utf8"));
  if (shotLog.demo !== true) fail("shotlog is not marked as demo data");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(shotLog.day ?? "")) fail("shotlog has no pinned day");
  const release = shotLog.release ?? shotLog.appVersion;
  if (!/^\d+\.\d+\.\d+$/.test(release ?? "")) fail("shotlog has no pinned release version");
  if (!shotLog.capturedAt) fail("shotlog has no capture timestamp");
  if (!Array.isArray(shotLog.files) || shotLog.files.length < 20)
    fail("shotlog file list is incomplete");
  for (const file of shotLog.files ?? []) {
    const full = path.join(SHOTS, file.lang, `${file.name}.webp`);
    if (!fs.existsSync(full)) {
      fail(`shotlog references missing file ${file.lang}/${file.name}.webp`);
      continue;
    }
    const sha = crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex");
    if (file.sha256 && sha !== file.sha256)
      fail(`shot ${file.lang}/${file.name}.webp does not match shotlog`);
  }
}

const manifestPath = path.join(RENDERS, "manifest.json");
let manifest = null;
if (fs.existsSync(manifestPath)) {
  manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (manifest.status !== "internal-draft-pending-approval")
    fail(`manifest status is ${manifest.status}, expected internal-draft-pending-approval`);
  for (const entry of manifest.renders ?? []) {
    const base = `${entry.file}-${entry.locale}-${entry.aspect.replace(":", "x")}`;
    for (const rel of [entry.video, entry.poster, entry.captions?.vtt, entry.captions?.srt]) {
      if (!rel) continue;
      const full = path.join(RENDERS, rel);
      if (!fs.existsSync(full)) fail(`manifest references missing ${rel}`);
    }
    if (entry.video) {
      const full = path.join(RENDERS, entry.video);
      if (
        fs.existsSync(full) &&
        crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex") !== entry.sha256
      )
        fail(`${base}: video checksum differs from manifest`);
    }
    if (!entry.qualifiers?.length) fail(`${base}: no qualifiers recorded`);
    if (!entry.gates || Object.values(entry.gates).length !== 4) fail(`${base}: gates missing`);
    const slate = SLATE.find((s) => s.id === entry.id);
    if (!slate) fail(`${base}: unknown slate id`);
    else {
      if (!slate.languages.includes(entry.locale)) fail(`${base}: locale not in slate`);
      if (!slate.aspects.includes(entry.aspect)) fail(`${base}: aspect not in slate`);
      if (entry.duration !== slate.duration) fail(`${base}: duration differs from slate`);
    }
    if (entry.approvals && Object.values(entry.approvals).some((value) => value !== "pending"))
      fail(`${base}: approvals must be recorded outside the manifest`);
  }
}

if (requireRenders) {
  if (!manifest) fail("missing docs/video/renders/manifest.json");
  else {
    const present = new Set(
      manifest.renders.map((entry) => `${entry.id}/${entry.locale}/${entry.aspect}`),
    );
    const required = [];
    for (const id of P0_IDS.filter((value) => RENDER_IDS.includes(value)))
      for (const lang of ["he", "en"]) required.push(`${id}/${lang}/16:9`);
    for (const id of ["M01", "M20"])
      for (const lang of ["he", "en"]) required.push(`${id}/${lang}/9:16`);
    for (const key of required) if (!present.has(key)) fail(`missing required P0 draft ${key}`);
  }
}

if (problems.length) {
  for (const problem of problems) console.error(`video:check: ${problem}`);
  console.error(`video:check: ${problems.length} problem(s)`);
  process.exit(1);
}
console.log(
  `video:check: ok — ${PRODUCTIONS.length} productions, ${SLATE.length} slate entries, ${manifest?.renders?.length ?? 0} draft render(s)`,
);
