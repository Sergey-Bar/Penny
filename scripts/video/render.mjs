#!/usr/bin/env node
// Renders Penny video drafts from the scene timeline in scripts/video/scenes.
//
//   node scripts/video/render.mjs --id M01 --locale he --aspect 16:9
//   node scripts/video/render.mjs --all --locales he,en --aspects 16:9
//
// Frames are drawn by Chromium from local HTML + the real demo screenshots in
// scripts/video/shots, then piped as JPEG into Playwright's bundled FFmpeg (VP9/WebM).
// No network, no outside assets, no personal data. Posters, captions and a per-file
// JSON entry are written next to the video; approvals stay pending in the manifest.
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { BADGE, DISCLAIMER, STABLE_LINKS, checkProduction, productionText } from "./claims.mjs";
import { ASPECTS, FPS, GATES, PUBLISH_STATUS, SLATE } from "./slate.mjs";
import { BY_ID, PRODUCTIONS } from "./scenes/index.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SHOTS = path.join(ROOT, "scripts", "video", "shots");
const FONTS = path.join(ROOT, "website", "assets", "fonts");
const DEFAULT_OUT = path.join(ROOT, "docs", "video", "renders");

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback = null) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : fallback;
};

function findFfmpeg() {
  const candidates = [
    process.env.FFMPEG,
    ...(() => {
      const base = path.join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
      try {
        return fs
          .readdirSync(base)
          .filter((name) => name.startsWith("ffmpeg-"))
          .sort()
          .reverse()
          .map((name) =>
            path.join(
              base,
              name,
              process.platform === "win32" ? "ffmpeg-win64.exe" : "ffmpeg-linux",
            ),
          );
      } catch {
        return [];
      }
    })(),
  ].filter(Boolean);
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

function findSystemFfmpeg() {
  if (process.env.SYSTEM_FFMPEG && fs.existsSync(process.env.SYSTEM_FFMPEG))
    return process.env.SYSTEM_FFMPEG;
  const probe = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" });
  return probe.status === 0 ? "ffmpeg" : null;
}

const esc = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const pick = (value, lang) =>
  value == null ? "" : typeof value === "string" ? value : (value[lang] ?? "");

const fontData = (name) =>
  `data:font/woff2;base64,${fs.readFileSync(path.join(FONTS, name)).toString("base64")}`;

let fontCssCache = null;
function fontCss() {
  if (fontCssCache) return fontCssCache;
  fontCssCache = `
@font-face{font-family:"Rubik";font-style:normal;font-weight:300 900;font-display:block;src:url("${fontData("rubik-hebrew.woff2")}") format("woff2");unicode-range:U+0590-05FF,U+200C-2010,U+20AA,U+25CC,U+FB1D-FB4F;}
@font-face{font-family:"Rubik";font-style:normal;font-weight:300 900;font-display:block;src:url("${fontData("rubik-latin.woff2")}") format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}
`;
  return fontCssCache;
}

const ICONS = {
  download: '<path d="M12 3v12m-4.5-4.5L12 15l4.5-4.5M4 20h16"/>',
  boundary:
    '<rect x="3" y="4" width="10" height="16" rx="2"/><path d="M16 7h5m-5 5h5m-5 5h5M13 10h3m-3 5h3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.01"/>',
  shield: '<path d="M12 3 5 6v5c0 4.5 2.8 8 7 10 4.2-2 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
  scale: '<path d="M12 3v18M5 7h14M7 7l-3 7h6L7 7zm10 0-3 7h6l-3-7z"/>',
  source: '<path d="M6 3h9l3 3v15H6z"/><path d="M9 11h6m-6 4h6"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M4.9 4.9l2.1 2.1m10 10 2.1 2.1M2 12h3m14 0h3M4.9 19.1 7 17m10-10 2.1-2.1"/>',
  refresh: '<path d="M20 12a8 8 0 0 1-14 5M4 12a8 8 0 0 1 14-5"/><path d="M18 3v4h-4M6 21v-4h4"/>',
  pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
};

const icon = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ICONS.info}</svg>`;

const shotSrc = (lang, name) => {
  const file = path.join(SHOTS, lang, `${name}.webp`);
  if (!fs.existsSync(file))
    throw new Error(
      `Missing source shot ${path.relative(ROOT, file)}. Run capture-shots.mjs first.`,
    );
  return pathToFileURL(file).href;
};

const localizeUrl = (value, lang) => {
  if (lang === "he") return value.replace("/Penny/en/", "/Penny/");
  if (lang === "en" && value.startsWith(STABLE_LINKS.site) && !value.includes("/Penny/en/"))
    return value.replace(STABLE_LINKS.site, `${STABLE_LINKS.site}en/`);
  return value;
};

function shotWindow(lang, shot, label, { zoom = false, className = "", standalone = false } = {}) {
  const src = shotSrc(lang, shot);
  const title = pick(label, lang);
  return `<div class="window ${zoom ? "zoom" : ""} ${standalone ? "standalone" : ""} ${className}">
    <div class="winbar"><span class="dot"></span><span class="dot"></span><span class="dot"></span>${title ? `<span class="winlabel">${esc(title)}</span>` : ""}</div>
    <div class="shot-wrap"><img src="${src}" alt="" /></div>
  </div>`;
}

function visualHtml(scene, lang) {
  const visual = scene.visual ?? { kind: "card" };
  switch (visual.kind) {
    case "shot":
      return `<div class="visual anim" data-delay="0.28" data-kind="zoom">${shotWindow(lang, visual.shot, visual.label, { zoom: visual.zoom === "top", standalone: visual.standalone })}</div>`;
    case "duo": {
      const [a, b] = visual.shots;
      const labels = visual.labels ?? [];
      return `<div class="visual anim" data-delay="0.28" data-kind="zoom"><div class="duo">
        <div class="duo-item first">${shotWindow(lang, a, labels[0], { className: "duo-window" })}</div>
        <div class="duo-item second">${shotWindow(lang, b, labels[1], { className: "duo-window" })}</div>
      </div></div>`;
    }
    case "card":
      return `<div class="visual anim" data-delay="0.28" data-kind="zoom"><div class="motion-card">
        ${visual.badgeText ? `<span class="beta-flag">${esc(visual.badgeText)}</span>` : ""}
        <div class="orb orb-a"></div><div class="orb orb-b"></div>
        <div class="icon-disc">${icon(visual.icon)}</div>
        <div class="card-wordmark">Penny</div>
      </div></div>`;
    case "url": {
      const chips = (visual.chips ?? [])
        .map(
          (chip) =>
            `<div class="file-chip">${icon("file")}<span>${esc(pick(chip, lang))}</span></div>`,
        )
        .join("");
      return `<div class="visual anim" data-delay="0.28" data-kind="zoom"><div class="url-visual">
        <div class="browser">
          <div class="browser-bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><div class="address">${icon("lock")}<span>${esc(visual.url)}</span></div></div>
          <div class="browser-body"><span class="official">${lang === "he" ? "עמוד ההפצות הרשמי של Penny" : "Penny's official releases page"}</span></div>
        </div>
        <div class="file-list">${chips}</div>
      </div></div>`;
    }
    case "warning":
      return `<div class="visual anim" data-delay="0.28" data-kind="zoom"><div class="warning-panel">
        <div class="warning-tri">!</div>
        <div class="warning-title">${esc(pick(visual.label, lang))}</div>
        <div class="warning-lines"><i></i><i></i><i></i></div>
      </div></div>`;
    case "diagram":
      return `<div class="visual anim" data-delay="0.28" data-kind="zoom"><div class="boundary-map">
        <div class="map-local">
          <div class="map-lock">${icon("lock")}</div>
          <b>${lang === "he" ? "המחשב שלכם" : "Your computer"}</b>
          <span>${lang === "he" ? "Penny והנתונים המקומיים" : "Penny and the local data"}</span>
        </div>
        <div class="map-arrow ${lang === "he" ? "rtl" : ""}">
          <span>${lang === "he" ? "רק מה שאתם בוחרים" : "Only what you choose"}</span>
          <svg viewBox="0 0 120 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12h108m-10-8 10 8-10 8"/></svg>
        </div>
        <div class="map-outs">
          <div class="map-out"><b>${lang === "he" ? "בנק או ספק" : "Bank or provider"}</b><span>${lang === "he" ? "כשמבקשים נתונים" : "when you request data"}</span></div>
          <div class="map-out"><b>${lang === "he" ? "ספק AI" : "AI provider"}</b><span>${lang === "he" ? "רק אם הפעלתם" : "only if you enable it"}</span></div>
          <div class="map-out"><b>${lang === "he" ? "גישה מרחוק" : "Remote access"}</b><span>${lang === "he" ? "רק אם הפעלתם" : "only if you enable it"}</span></div>
        </div>
      </div></div>`;
    case "end": {
      const links = (visual.links ?? [])
        .map((link) => {
          const value = localizeUrl(link.value, lang);
          return `<div class="link-card">
            <span class="link-pill">${icon("download")}<span>${esc(pick(link.label, lang))}</span></span>
            <code>${esc(value.replace(/^https?:\/\//, ""))}</code>
          </div>`;
        })
        .join("");
      const bg = visual.shot
        ? `<div class="end-shot">${shotWindow(lang, visual.shot, null, { className: "end-window" })}</div>`
        : `<div class="end-mark">${icon("lock")}</div>`;
      return `<div class="visual anim" data-delay="0.28" data-kind="zoom"><div class="end-visual ${visual.shot ? "has-shot" : ""}">${bg}<div class="link-stack">${links}</div></div></div>`;
    }
    default:
      return "";
  }
}

const CSS = `
:root{color-scheme:light;}
*{box-sizing:border-box;}
html,body{margin:0;padding:0;background:#000;}
body{font-family:"Rubik",system-ui,sans-serif;-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision;}
#stage{position:relative;overflow:hidden;width:WIDTHpx;height:HEIGHTpx;background:var(--canvas);color:var(--ink);}
#stage[data-theme="light"]{--canvas:#f7f6f3;--surface:#ffffff;--ink:#0e0d12;--ink-2:#57555f;--ink-3:#6b6974;--line:rgba(14,13,18,.10);--brand:#1440e6;--brand-fg:#1440e6;--brand-soft:#e7ecff;--ok:#12703c;--warn:#9a4d00;--warn-soft:#fff3df;--alert:#b3261e;--shadow:0 0 0 1px var(--line),0 2px 4px rgba(14,13,18,.05),0 34px 70px -28px rgba(20,40,120,.38);}
#stage[data-theme="dark"]{--canvas:#0c0b0e;--surface:#16151a;--ink:#f3f2f5;--ink-2:#b4b1bc;--ink-3:#908d99;--line:rgba(255,255,255,.10);--brand:#3a60f0;--brand-fg:#8ea8ff;--brand-soft:rgba(127,160,255,.14);--ok:#5fd08f;--warn:#f0a95a;--warn-soft:rgba(240,169,90,.12);--alert:#ff8a80;--shadow:0 0 0 1px var(--line),0 2px 4px rgba(0,0,0,.30),0 36px 80px -30px rgba(0,0,0,.75);}
.scene{position:absolute;inset:0;overflow:hidden;display:none;}
.scene .bg{position:absolute;inset:0;}
#stage[data-theme="light"] .scene .bg{background:
  radial-gradient(900px 600px at 12% 0%, rgba(20,64,230,.13), transparent 65%),
  radial-gradient(700px 500px at 100% 100%, rgba(18,112,60,.08), transparent 70%),
  var(--canvas);}
#stage[data-theme="dark"] .scene .bg{background:
  radial-gradient(900px 650px at 15% 5%, rgba(58,96,240,.24), transparent 68%),
  radial-gradient(700px 500px at 95% 100%, rgba(18,112,60,.10), transparent 70%),
  var(--canvas);}
.inner{position:absolute;inset:0;padding:116px 88px 204px;}
.split{display:flex;align-items:center;gap:76px;width:100%;height:100%;}
.copy{flex:0 0 43%;min-width:0;display:flex;flex-direction:column;gap:26px;}
.visual{flex:1;min-width:0;height:100%;display:flex;align-items:center;justify-content:center;position:relative;}
.kicker{display:inline-flex;align-items:center;gap:12px;font-size:24px;font-weight:700;letter-spacing:.02em;color:var(--brand-fg);}
.kicker::before{content:"";width:34px;height:4px;border-radius:99px;background:var(--brand);flex:none;}
.title{font-family:"Rubik",system-ui,sans-serif;font-size:74px;line-height:1.07;font-weight:800;letter-spacing:-.02em;margin:0;text-wrap:balance;word-break:normal;overflow-wrap:break-word;}
[dir="rtl"] .title{letter-spacing:0;line-height:1.12;}
.body{font-size:30px;line-height:1.5;color:var(--ink-2);font-weight:450;margin:0;text-wrap:pretty;}
[dir="rtl"] .body{line-height:1.6;}
.top{position:absolute;z-index:20;top:0;left:0;right:0;display:flex;justify-content:space-between;align-items:center;padding:38px 88px 0;}
.brand{display:flex;align-items:center;gap:14px;font-size:29px;font-weight:700;letter-spacing:-.01em;}
.mark{width:46px;height:46px;border-radius:14px;background:var(--ink);color:var(--canvas);display:grid;place-items:center;font-weight:800;font-size:24px;line-height:1;}
.top-right{display:flex;align-items:center;gap:14px;}
.badge{display:inline-flex;align-items:center;gap:10px;background:var(--brand-soft);color:var(--brand-fg);border-radius:999px;padding:10px 18px;font-size:20px;font-weight:600;box-shadow:0 0 0 1px rgba(20,64,230,.14);}
.badge i{width:10px;height:10px;border-radius:50%;background:var(--brand);flex:none;}
.window{width:100%;border-radius:22px;background:var(--surface);box-shadow:var(--shadow);overflow:hidden;border:1px solid var(--line);}
.winbar{height:42px;display:flex;align-items:center;gap:8px;padding:0 18px;border-bottom:1px solid var(--line);background:color-mix(in srgb,var(--surface) 88%,var(--ink) 4%);}
.winbar .dot{width:10px;height:10px;border-radius:50%;background:var(--line);border:1px solid color-mix(in srgb,var(--ink) 18%,transparent);}
.winlabel{margin-inline-start:auto;font-size:18px;color:var(--ink-3);font-weight:500;}
.shot-wrap{overflow:hidden;background:var(--surface);}
.shot-wrap img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;object-position:top center;}
.window.zoom .shot-wrap img{transform:scale(1.12);transform-origin:top center;}
.visual > .window{max-height:100%;}
.duo{position:relative;width:100%;height:100%;min-height:520px;}
.duo-item{position:absolute;}
.duo-item.first{width:90%;top:3%;inset-inline-start:0;}
.duo-item.second{width:63%;bottom:1%;inset-inline-end:0;}
.duo-window{box-shadow:0 0 0 1px var(--line),0 24px 50px -18px rgba(0,0,0,.42);}
.motion-card{position:relative;width:100%;height:100%;max-height:660px;border-radius:40px;background:linear-gradient(145deg,var(--brand-soft),var(--surface) 66%);box-shadow:var(--shadow);display:flex;align-items:center;justify-content:center;overflow:hidden;}
.orb{position:absolute;border-radius:50%;filter:blur(2px);opacity:.9;}
.orb-a{width:360px;height:360px;inset-inline-start:-120px;top:-110px;background:radial-gradient(circle at 35% 35%,rgba(20,64,230,.34),rgba(20,64,230,0) 70%);}
.orb-b{width:420px;height:420px;inset-inline-end:-140px;bottom:-160px;background:radial-gradient(circle at 50% 50%,rgba(18,112,60,.25),rgba(18,112,60,0) 70%);}
.icon-disc{width:210px;height:210px;border-radius:50%;display:grid;place-items:center;background:var(--brand);color:#fff;box-shadow:0 30px 70px -20px rgba(20,64,230,.65);}
.icon-disc svg{width:104px;height:104px;}
.card-wordmark{position:absolute;bottom:34px;inset-inline-end:42px;font-size:28px;font-weight:700;color:var(--ink-2);opacity:.8;}
.beta-flag{position:absolute;top:30px;inset-inline-start:34px;background:var(--brand);color:#fff;border-radius:999px;padding:10px 20px;font-size:22px;font-weight:700;}
.url-visual{width:100%;display:flex;flex-direction:column;gap:24px;}
.browser{border-radius:22px;background:var(--surface);box-shadow:var(--shadow);overflow:hidden;border:1px solid var(--line);}
.browser-bar{display:flex;align-items:center;gap:8px;padding:16px 18px;border-bottom:1px solid var(--line);}
.browser-bar .dot{width:10px;height:10px;border-radius:50%;background:var(--line);}
.address{margin-inline-start:12px;flex:1;display:flex;align-items:center;gap:10px;background:color-mix(in srgb,var(--ink) 6%,transparent);border-radius:999px;padding:10px 18px;font-size:22px;color:var(--ink-2);font-weight:500;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;}
.address svg{width:20px;height:20px;flex:none;color:var(--ok);}
.browser-body{padding:44px 28px;display:flex;justify-content:center;}
.official{font-size:26px;font-weight:600;color:var(--ink-2);}
.file-list{display:flex;flex-direction:column;gap:14px;}
.file-chip{display:flex;align-items:center;gap:14px;padding:18px 22px;border-radius:16px;background:var(--surface);box-shadow:var(--shadow);font-size:23px;font-weight:550;color:var(--ink);}
.file-chip svg{width:26px;height:26px;color:var(--brand-fg);flex:none;}
.warning-panel{width:100%;max-height:620px;height:100%;border-radius:36px;background:var(--warn-soft);border:2px solid color-mix(in srgb,var(--warn) 45%,transparent);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px;padding:44px;text-align:center;}
.warning-tri{width:130px;height:130px;border-radius:50%;background:var(--warn);color:#fff;display:grid;place-items:center;font-size:84px;font-weight:800;line-height:1;}
.warning-title{font-size:42px;font-weight:750;color:var(--warn);}
.warning-lines{display:flex;flex-direction:column;gap:12px;width:72%;}
.warning-lines i{height:12px;border-radius:99px;background:color-mix(in srgb,var(--warn) 22%,transparent);}
.warning-lines i:nth-child(2){width:86%;margin-inline:auto;}
.warning-lines i:nth-child(3){width:62%;margin-inline:auto;}
.boundary-map{width:100%;height:100%;max-height:620px;display:flex;align-items:center;justify-content:center;gap:18px;}
.map-local{flex:0 0 30%;border-radius:28px;background:var(--surface);box-shadow:var(--shadow);padding:30px 22px;display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center;}
.map-lock{width:86px;height:86px;border-radius:50%;background:var(--brand);color:#fff;display:grid;place-items:center;margin-bottom:8px;}
.map-lock svg{width:42px;height:42px;}
.map-local b{font-size:26px;font-weight:700;}
.map-local span{font-size:19px;color:var(--ink-2);line-height:1.35;}
.map-arrow{flex:1;display:flex;flex-direction:column;align-items:center;gap:10px;color:var(--brand-fg);min-width:0;}
.map-arrow span{font-size:17px;font-weight:600;text-align:center;white-space:nowrap;}
.map-arrow svg{width:100%;max-width:140px;height:28px;}
.map-arrow.rtl svg{transform:scaleX(-1);}
.map-outs{flex:0 0 36%;display:flex;flex-direction:column;gap:14px;}
.map-out{border-radius:20px;background:var(--surface);box-shadow:var(--shadow);padding:18px 20px;display:flex;flex-direction:column;gap:4px;}
.map-out b{font-size:23px;font-weight:650;}
.map-out span{font-size:18px;color:var(--ink-2);line-height:1.3;}
.end-visual{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;}
.end-visual.has-shot .end-shot{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;opacity:.34;filter:saturate(.7);}
.end-window{max-width:88%;}
.end-window .winbar{display:none;}
.end-mark{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;opacity:.14;}
.end-mark svg{width:380px;height:380px;}
.link-stack{position:relative;z-index:2;display:flex;flex-direction:column;gap:18px;width:min(100%,600px);}
.link-card{display:flex;flex-direction:column;gap:8px;padding:22px 24px;border-radius:22px;background:color-mix(in srgb,var(--surface) 92%,transparent);box-shadow:var(--shadow);backdrop-filter:blur(8px);}
.link-pill{display:inline-flex;align-items:center;gap:12px;font-size:25px;font-weight:700;color:var(--ink);}
.link-pill svg{width:26px;height:26px;color:var(--brand-fg);flex:none;}
.link-card code{font-family:"Rubik",monospace;font-size:19px;color:var(--ink-2);word-break:break-all;direction:ltr;text-align:start;}
#footer{position:absolute;z-index:18;left:0;right:0;bottom:0;padding:44px 88px 30px;color:var(--ink);}
#stage[data-theme="light"] #footer{background:linear-gradient(to top,var(--canvas) 58%,rgba(247,246,243,.92) 78%,rgba(247,246,243,0));}
#stage[data-theme="dark"] #footer{background:linear-gradient(to top,var(--canvas) 58%,rgba(12,11,14,.92) 78%,rgba(12,11,14,0));}
.progress{height:4px;border-radius:99px;background:color-mix(in srgb,var(--ink) 12%,transparent);overflow:hidden;margin-bottom:16px;}
.progress i{display:block;height:100%;width:0;background:var(--brand);border-radius:99px;}
.caption{font-size:26px;line-height:1.42;font-weight:500;text-align:center;max-width:1580px;margin:0 auto;min-height:74px;display:flex;align-items:center;justify-content:center;text-wrap:pretty;}
.footnote{font-size:20px;line-height:1.4;color:var(--ink-2);text-align:center;margin-top:8px;opacity:0;min-height:0;}
[data-aspect="9:16"] .inner{padding:142px 64px 404px;}
[data-aspect="9:16"] .split{flex-direction:column;align-items:stretch;gap:44px;justify-content:center;}
[data-aspect="9:16"] .copy{flex:0 0 auto;gap:22px;}
[data-aspect="9:16"] .title{font-size:72px;}
[data-aspect="9:16"] .body{font-size:33px;}
[data-aspect="9:16"] .visual{flex:1;min-height:0;height:auto;width:100%;max-height:900px;}
[data-aspect="9:16"] .top{padding:52px 64px 0;}
[data-aspect="9:16"] .brand{font-size:32px;}
[data-aspect="9:16"] .badge{font-size:22px;padding:12px 20px;}
[data-aspect="9:16"] .duo{min-height:760px;}
[data-aspect="9:16"] .motion-card{max-height:820px;}
[data-aspect="9:16"] .boundary-map{flex-direction:column;max-height:none;gap:16px;}
[data-aspect="9:16"] .map-local{flex:0 0 auto;width:78%;flex-direction:row;text-align:start;padding:22px 26px;}
[data-aspect="9:16"] .map-lock{width:70px;height:70px;margin:0;flex:none;}
[data-aspect="9:16"] .map-lock svg{width:34px;height:34px;}
[data-aspect="9:16"] .map-arrow{flex:0 0 auto;width:70%;}
[data-aspect="9:16"] .map-arrow svg{max-width:110px;height:24px;}
[data-aspect="9:16"] .map-outs{flex:0 0 auto;width:100%;}
[data-aspect="9:16"] .map-out{flex-direction:row;align-items:baseline;justify-content:space-between;gap:18px;}
[data-aspect="9:16"] #footer{padding:60px 58px 46px;}
[data-aspect="9:16"] .caption{font-size:28px;min-height:96px;max-width:960px;}
[data-aspect="9:16"] .footnote{font-size:22px;}
[data-aspect="9:16"] .link-stack{width:100%;}
[data-aspect="1:1"] .inner{padding:102px 68px 190px;}
[data-aspect="1:1"] .title{font-size:56px;}
[data-aspect="1:1"] .body{font-size:24px;}
[data-aspect="1:1"] .duo{min-height:360px;}
[data-aspect="1:1"] .boundary-map{flex-direction:column;}
[data-aspect="1:1"] .map-local{flex-direction:row;text-align:start;}
[data-aspect="1:1"] .map-outs{width:100%;}
[data-aspect="1:1"] #footer{padding:30px 68px 24px;}
[data-aspect="1:1"] .caption{font-size:21px;min-height:56px;}
`;

function sceneHtml(scene, index, production, lang) {
  const theme = scene.theme ?? production.theme ?? "light";
  const kicker = pick(scene.kicker, lang);
  const title = pick(scene.title, lang);
  const body = Array.isArray(scene.body)
    ? scene.body.map((line) => pick(line, lang)).filter(Boolean)
    : [pick(scene.body, lang)].filter(Boolean);
  return `<section class="scene" data-theme="${theme}" data-index="${index}">
    <div class="bg"></div>
    <div class="inner"><div class="split">
      <div class="copy">
        ${kicker ? `<div class="kicker anim" data-delay="0.08" data-kind="fade">${esc(kicker)}</div>` : ""}
        <h1 class="title anim" data-delay="0.16" data-kind="rise">${esc(title)}</h1>
        ${body.map((line, i) => `<p class="body anim" data-delay="${0.26 + i * 0.08}" data-kind="rise">${esc(line)}</p>`).join("")}
      </div>
      ${visualHtml(scene, lang)}
    </div></div>
  </section>`;
}

function buildHtml(production, slate, lang, aspect) {
  const dir = lang === "he" ? "rtl" : "ltr";
  const { width, height } = ASPECTS[aspect];
  const theme = production.theme ?? "light";
  const showBadge = (production.qualifiers ?? []).includes("demo-data");
  const scenes = production.scenes
    .map((scene, i) => sceneHtml(scene, i, production, lang))
    .join("\n");
  const timing = [];
  let cursor = 0;
  for (const scene of production.scenes) {
    timing.push({
      start: cursor,
      end: cursor + scene.seconds,
      caption: pick(scene.caption ?? scene.title, lang),
      footnote: scene.footnote ? pick(scene.footnote, lang) : "",
      disclaimer: !!scene.disclaimer,
    });
    cursor += scene.seconds;
  }
  const data = {
    duration: cursor,
    scenes: timing,
    disclaimer: DISCLAIMER[lang],
  };
  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head><meta charset="utf-8"><style>
${fontCss()}
${CSS.replaceAll("WIDTH", String(width)).replaceAll("HEIGHT", String(height))}
</style></head>
<body>
<div id="stage" data-theme="${theme}" data-aspect="${aspect}">
  ${scenes}
  <header class="top">
    <div class="brand"><span class="mark">P</span><span>Penny</span></div>
    <div class="top-right">${showBadge ? `<span class="badge"><i></i>${esc(BADGE[lang])}</span>` : ""}</div>
  </header>
  <footer id="footer">
    <div class="progress"><i id="progress-bar"></i></div>
    <div class="caption" id="caption"></div>
    <div class="footnote" id="footnote"></div>
  </footer>
</div>
<script>
const DATA = ${JSON.stringify(data).replaceAll("<", "\\u003c")};
const stage = document.getElementById("stage");
const sceneEls = [...document.querySelectorAll(".scene")];
const captionEl = document.getElementById("caption");
const footnoteEl = document.getElementById("footnote");
const progressEl = document.getElementById("progress-bar");
const aspect = stage.dataset.aspect;
const clamp = (v) => Math.max(0, Math.min(1, v));
const easeOut = (p) => 1 - Math.pow(1 - p, 3);
const FADE = aspect === "9:16" ? 0.32 : 0.28;
let activeIndex = -1;
function fitAll() {
  const maxTitleLines = aspect === "9:16" ? 5 : 4;
  for (const el of document.querySelectorAll(".title")) {
    let size = parseFloat(getComputedStyle(el).fontSize);
    const maxH = size * 1.16 * maxTitleLines + 4;
    let guard = 0;
    while (el.scrollHeight > maxH && size > 36 && guard++ < 40) {
      size -= 2;
      el.style.fontSize = size + "px";
    }
  }
  for (const el of document.querySelectorAll(".copy")) {
    let guard = 0;
    while (el.scrollHeight > el.clientHeight + 48 && guard++ < 20) {
      for (const child of el.querySelectorAll(".title, .body")) {
        const current = parseFloat(getComputedStyle(child).fontSize);
        if (current > 26) child.style.fontSize = Math.max(26, current - 2) + "px";
      }
    }
  }
}
window.__seek = (t) => {
  const total = DATA.duration;
  progressEl.style.width = Math.max(0, Math.min(100, (t / total) * 100)) + "%";
  let active = DATA.scenes.length - 1;
  for (let i = 0; i < DATA.scenes.length; i++) {
    if (t >= DATA.scenes[i].start) active = i;
  }
  for (let i = 0; i < sceneEls.length; i++) {
    const s = DATA.scenes[i];
    const local = t - s.start;
    const isLast = i === DATA.scenes.length - 1;
    const visible = local >= 0 ? (isLast || local <= s.end - s.start + FADE + 0.02) : false;
    const el = sceneEls[i];
    if (!visible) {
      el.style.display = "none";
      continue;
    }
    el.style.display = "block";
    const dur = s.end - s.start;
    const inOpacity = i === 0 ? easeOut(clamp((local + 0.001) / 0.22)) : easeOut(clamp(local / FADE));
    const outOpacity = isLast
      ? 1 - easeOut(clamp((local - (dur - FADE)) / FADE))
      : local <= dur
        ? 1
        : 1 - easeOut(clamp((local - dur) / FADE));
    el.style.opacity = String(Math.max(0, Math.min(1, inOpacity * outOpacity)));
    for (const child of el.querySelectorAll(".anim")) {
      const delay = parseFloat(child.dataset.delay || "0");
      const kind = child.dataset.kind || "rise";
      const p = easeOut(clamp((local - delay) / 0.55));
      if (kind === "fade") {
        child.style.opacity = String(p);
      } else if (kind === "zoom") {
        const progress = clamp(local / dur);
        const scale = (0.965 + 0.035 * p) * (1 + 0.022 * progress);
        child.style.opacity = String(p);
        child.style.transform = "scale(" + scale.toFixed(4) + ")";
      } else {
        child.style.opacity = String(p);
        child.style.transform = "translateY(" + ((1 - p) * 26).toFixed(2) + "px)";
      }
    }
  }
  const activeScene = DATA.scenes[active];
  if (active !== activeIndex) {
    activeIndex = active;
    captionEl.textContent = activeScene.caption || "";
    const hasFoot = !!activeScene.footnote;
    footnoteEl.textContent = hasFoot ? activeScene.footnote : "";
    footnoteEl.style.opacity = hasFoot ? "1" : "0";
    const len = (activeScene.caption || "").length;
    let base = aspect === "9:16" ? 28 : 26;
    if (len > 190) base -= 4;
    if (len > 260) base -= 3;
    captionEl.style.fontSize = base + "px";
    requestAnimationFrame(fitAll);
  }
  const localActive = t - activeScene.start;
  const capIn = easeOut(clamp(localActive / 0.25));
  captionEl.style.opacity = String(0.25 + 0.75 * capIn);
};
window.__ready = (async () => {
  await document.fonts.ready;
  fitAll();
  window.__seek(0);
  return true;
})();
</script>
</body></html>`;
}

function vttTime(seconds) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const millis = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
}

function srtTime(seconds) {
  return vttTime(seconds).replace(".", ",");
}

function buildCaptions(production, lang) {
  const cues = [];
  let cursor = 0;
  for (const scene of production.scenes) {
    const start = cursor;
    cursor += scene.seconds;
    const lines = [pick(scene.caption ?? scene.title, lang)];
    if (scene.disclaimer) lines.push(DISCLAIMER[lang]);
    cues.push({ start, end: cursor, text: lines.filter(Boolean).join("\n") });
  }
  const vtt = [
    "WEBVTT",
    "",
    `NOTE ${production.id} ${lang} draft captions`,
    "",
    ...cues.map(
      (cue, i) => `${i + 1}\n${vttTime(cue.start)} --> ${vttTime(cue.end)}\n${cue.text}\n`,
    ),
  ].join("\n");
  let n = 0;
  const srt = cues
    .map((cue) => `${++n}\n${srtTime(cue.start)} --> ${srtTime(cue.end)}\n${cue.text}\n`)
    .join("\n");
  return { vtt, srt };
}

async function ensureFfmpegBinary() {
  const bin = findFfmpeg();
  if (!bin)
    throw new Error("Playwright FFmpeg binary not found under %LOCALAPPDATA%/ms-playwright.");
  return bin;
}

async function renderVideo({ production, slate, lang, aspect, outDir, ffmpeg }) {
  if (!production.scenes || !production.scenes.length)
    throw new Error(`${production.id}: no scenes`);
  const { width, height } = ASPECTS[aspect];
  const base = `${slate.file}-${lang}-${aspect.replace(":", "x")}`;
  const webmPath = path.join(outDir, `${base}.webm`);
  const posterPath = path.join(outDir, `${base}-poster.webp`);
  const vttPath = path.join(outDir, `${base}.${lang}.vtt`);
  const srtPath = path.join(outDir, `${base}.${lang}.srt`);
  const htmlPath = path.join(os.tmpdir(), `penny-video-${base}.html`);
  fs.writeFileSync(htmlPath, buildHtml(production, slate, lang, aspect));

  const browser = await chromium.launch({
    headless: true,
    args: ["--allow-file-access-from-files", "--font-render-hinting=none", "--disable-lcd-text"],
  });
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    colorScheme: "light",
    reducedMotion: "no-preference",
  });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
  await page.evaluate(() => window.__ready);
  await page.evaluate(() => document.fonts.ready);
  if (flag("debug")) {
    const metrics = await page.evaluate(() =>
      [...document.querySelectorAll(".copy")].slice(0, 2).map((copy) => ({
        copyW: copy.clientWidth,
        copyH: copy.clientHeight,
        copyScrollH: copy.scrollHeight,
        titleSize: getComputedStyle(copy.querySelector(".title")).fontSize,
        titleH: copy.querySelector(".title").scrollHeight,
        titleText: copy.querySelector(".title").textContent,
      })),
    );
    console.error("debug metrics:", JSON.stringify(metrics));
  }
  const cdp = await context.newCDPSession(page);
  await cdp.send("Page.enable");

  const duration = production.scenes.reduce((sum, scene) => sum + scene.seconds, 0);
  const totalFrames = Math.round(duration * FPS);
  const ffArgs = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-f",
    "image2pipe",
    "-vcodec",
    "mjpeg",
    "-framerate",
    String(FPS),
    "-i",
    "pipe:0",
    "-c:v",
    "libvpx-vp9",
    "-b:v",
    "0",
    "-crf",
    "36",
    "-deadline",
    "good",
    "-cpu-used",
    "4",
    "-row-mt",
    "1",
    "-pix_fmt",
    "yuv420p",
    "-an",
    webmPath,
  ];
  const encoder = spawn(ffmpeg, ffArgs, { stdio: ["pipe", "inherit", "inherit"] });
  const encodeClosed = once(encoder, "close");
  let encoderError = null;
  const encoderFailed = new Promise((_, reject) => {
    const fail = (error) => {
      encoderError = error;
      reject(error);
    };
    encoder.once("error", fail);
    encoder.stdin.once("error", fail);
  });
  encoderFailed.catch(() => {});
  const started = Date.now();
  for (let frame = 0; frame < totalFrames && !encoderError; frame++) {
    const t = frame / FPS;
    await page.evaluate((tt) => window.__seek(tt), t);
    const shot = await cdp.send("Page.captureScreenshot", {
      format: "jpeg",
      quality: 90,
      captureBeyondViewport: false,
      fromSurface: true,
    });
    const buffer = Buffer.from(shot.data, "base64");
    if (!encoder.stdin.write(buffer)) {
      await Promise.race([once(encoder.stdin, "drain"), encoderFailed]);
    }
  }
  if (!encoderError) encoder.stdin.end();
  const [code] = await encodeClosed;
  if (encoderError) throw encoderError;
  if (code !== 0) throw new Error(`${production.id}/${lang}/${aspect}: ffmpeg exited with ${code}`);
  if (consoleErrors.length)
    throw new Error(`${production.id}: page errors: ${consoleErrors.join(" | ")}`);

  // Poster: a settled moment in the first scene, captured as lossless PNG then compressed to WebP.
  const posterTime = Math.min(2.2, production.scenes[0].seconds * 0.62);
  await page.evaluate((tt) => window.__seek(tt), posterTime);
  const pngB64 = await cdp.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
    fromSurface: true,
  });
  await sharp(Buffer.from(pngB64.data, "base64")).webp({ quality: 82 }).toFile(posterPath);

  const { vtt, srt } = buildCaptions(production, lang);
  fs.writeFileSync(vttPath, vtt);
  fs.writeFileSync(srtPath, srt);

  let mp4 = null;
  const systemFfmpeg = findSystemFfmpeg();
  if (systemFfmpeg) {
    const mp4Path = path.join(outDir, `${base}.mp4`);
    const result = spawnSync(
      systemFfmpeg,
      [
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        webmPath,
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-an",
        mp4Path,
      ],
      { stdio: "inherit" },
    );
    if (result.status === 0) mp4 = path.relative(outDir, mp4Path).replaceAll("\\", "/");
  }

  await context.close();
  await browser.close();
  fs.rmSync(htmlPath, { force: true });

  const stat = fs.statSync(webmPath);
  const entry = {
    id: production.id,
    file: slate.file,
    slug: slate.slug,
    locale: lang,
    aspect,
    width,
    height,
    fps: FPS,
    duration,
    frames: totalFrames,
    title: pick(slate.title, lang),
    role: slate.role,
    status: PUBLISH_STATUS.default,
    gates: GATES,
    approvals: { G1: "pending", G2: "pending", G3: "pending", G4: "pending" },
    qualifiers: production.qualifiers ?? [],
    disclaimer: DISCLAIMER[lang],
    demoBadge: (production.qualifiers ?? []).includes("demo-data"),
    audio: null,
    video: path.relative(outDir, webmPath).replaceAll("\\", "/"),
    mp4,
    mp4Note: mp4
      ? null
      : "System FFmpeg with H.264 is not installed; WebM is the master draft until the MP4 fallback is encoded.",
    poster: path.relative(outDir, posterPath).replaceAll("\\", "/"),
    captions: {
      vtt: path.relative(outDir, vttPath).replaceAll("\\", "/"),
      srt: path.relative(outDir, srtPath).replaceAll("\\", "/"),
      burnedIn: true,
    },
    bytes: stat.size,
    sha256: crypto.createHash("sha256").update(fs.readFileSync(webmPath)).digest("hex"),
    sources: {
      shots: [
        ...new Set(
          production.scenes.flatMap((scene) => {
            const v = scene.visual ?? {};
            if (v.kind === "shot" || v.kind === "end") return v.shot ? [v.shot] : [];
            if (v.kind === "duo") return v.shots ?? [];
            return [];
          }),
        ),
      ],
      shotLog: fs.existsSync(path.join(SHOTS, "shotlog.json"))
        ? JSON.parse(fs.readFileSync(path.join(SHOTS, "shotlog.json"), "utf8"))
        : null,
      links: [STABLE_LINKS.demo, STABLE_LINKS.download, STABLE_LINKS.site],
      scriptText: productionText(production, lang),
    },
    render: {
      renderer: "scripts/video/render.mjs",
      browser: "playwright-chromium",
      encoder: "playwright-ffmpeg-libvpx-vp9",
      renderedAt: new Date().toISOString(),
      elapsedSeconds: Number(((Date.now() - started) / 1000).toFixed(1)),
    },
  };
  entry.sources.shotLog = entry.sources.shotLog
    ? {
        appVersion: entry.sources.shotLog.appVersion,
        day: entry.sources.shotLog.day,
        demo: entry.sources.shotLog.demo,
      }
    : null;
  return entry;
}

function writeManifest(outDir) {
  const manifestPath = path.join(outDir, "manifest.json");
  const prior = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, "utf8"))
    : { renders: [] };
  const map = new Map(
    (prior.renders ?? []).map((entry) => [`${entry.id}/${entry.locale}/${entry.aspect}`, entry]),
  );
  for (const name of fs.readdirSync(outDir)) {
    if (!name.endsWith(".entry.json")) continue;
    const entry = JSON.parse(fs.readFileSync(path.join(outDir, name), "utf8"));
    map.set(`${entry.id}/${entry.locale}/${entry.aspect}`, entry);
  }
  const renders = [...map.values()].sort((a, b) =>
    `${a.id}/${a.locale}/${a.aspect}`.localeCompare(`${b.id}/${b.locale}/${b.aspect}`),
  );
  const manifest = {
    generatedAt: new Date().toISOString(),
    platform: "penny-video-studio",
    status: PUBLISH_STATUS.default,
    note: "Draft renders. Nothing here is approved for public publishing until G1-G4 sign-off is recorded outside this file.",
    stableLinks: STABLE_LINKS,
    slate: SLATE.map((entry) => ({
      id: entry.id,
      file: entry.file,
      priority: entry.priority,
      duration: entry.duration,
      aspects: entry.aspects,
      languages: entry.languages,
    })),
    renders,
  };
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

async function main() {
  const outDir = option("out", DEFAULT_OUT);
  fs.mkdirSync(outDir, { recursive: true });
  const deliverables = [];
  if (flag("all")) {
    const locales = option("locales", "he,en").split(",").filter(Boolean);
    const only = option("only") ? option("only").split(",") : null;
    const aspectFilter = option("aspects") ? option("aspects").split(",") : ["16:9"];
    if (Object.keys(BY_ID).length === 0) throw new Error("No productions");
    const push = (production, slate, lang, aspect) => {
      const stem = `${slate.file}-${lang}-${aspect.replace(":", "x")}`;
      const done =
        fs.existsSync(path.join(outDir, `${stem}.entry.json`)) &&
        fs.existsSync(path.join(outDir, `${stem}.webm`));
      if (!flag("force") && done) return;
      deliverables.push({ production, slate, lang, aspect });
    };
    if (flag("full")) {
      for (const production of PRODUCTIONS) {
        if (only && !only.includes(production.id)) continue;
        const slate = SLATE.find((entry) => entry.id === production.id);
        for (const lang of locales)
          for (const aspect of slate.aspects) push(production, slate, lang, aspect);
      }
    } else {
      for (const production of PRODUCTIONS) {
        if (only && !only.includes(production.id)) continue;
        const slate = SLATE.find((entry) => entry.id === production.id);
        if (!slate) throw new Error(`${production.id}: not in slate`);
        for (const lang of locales)
          for (const aspect of aspectFilter)
            if (slate.aspects.includes(aspect)) push(production, slate, lang, aspect);
      }
    }
  } else {
    const id = option("id", "M01");
    const production = BY_ID[id];
    if (!production)
      throw new Error(`Unknown id ${id}. Available: ${Object.keys(BY_ID).join(", ")}`);
    const slate = SLATE.find((entry) => entry.id === id);
    const lang = option("locale", "he");
    const aspect = option("aspect", "16:9");
    deliverables.push({ production, slate, lang, aspect });
  }

  // Claims gate before any frame is rendered.
  const failures = [];
  for (const production of PRODUCTIONS) failures.push(...checkProduction(production));
  if (failures.length) {
    for (const failure of failures) console.error(`video claims: ${failure}`);
    process.exit(1);
  }

  if (!deliverables.length) {
    const manifest = writeManifest(outDir);
    console.log(
      `video: nothing new to render (${manifest.renders.length} draft render(s) in ${outDir})`,
    );
    return;
  }
  const ffmpeg = await ensureFfmpegBinary();
  const concurrency =
    flag("all") && !flag("serial") ? Math.max(1, Number(option("concurrency", "3"))) : 1;
  const queue = [...deliverables];
  let completed = 0;

  async function worker() {
    while (queue.length) {
      const item = queue.shift();
      if (!item) return;
      process.stdout.write(
        `render ${item.production.id} ${item.lang} ${item.aspect} -> ${item.slate.file}-${item.lang}-${item.aspect.replace(":", "x")}.webm\n`,
      );
      const entry = await renderVideo({ ...item, outDir, ffmpeg });
      const entryName = `${item.slate.file}-${item.lang}-${item.aspect.replace(":", "x")}.entry.json`;
      fs.writeFileSync(path.join(outDir, entryName), `${JSON.stringify(entry, null, 2)}\n`);
      completed++;
      process.stdout.write(
        `done ${item.production.id} ${item.lang} ${item.aspect} (${entry.bytes} bytes, ${entry.render.elapsedSeconds}s, ${completed}/${deliverables.length})\n`,
      );
    }
  }

  // For parallel runs each worker is its own process to keep Chromium and FFmpeg independent.
  if (concurrency > 1 && flag("all")) {
    const chunks = Array.from({ length: Math.min(concurrency, deliverables.length) }, () => []);
    deliverables.forEach((item, i) => chunks[i % chunks.length].push(item));
    const childScript = fileURLToPath(import.meta.url);
    await Promise.all(
      chunks.map(async (chunk, index) => {
        for (const item of chunk) {
          const childArgs = [
            childScript,
            "--id",
            item.production.id,
            "--locale",
            item.lang,
            "--aspect",
            item.aspect,
            "--out",
            outDir,
          ];
          const child = spawn(process.execPath, childArgs, { stdio: "inherit" });
          const [status] = await once(child, "close");
          if (status !== 0)
            throw new Error(
              `worker ${index} failed on ${item.production.id}/${item.lang}/${item.aspect}`,
            );
        }
      }),
    );
  } else {
    await Promise.all(
      Array.from({ length: Math.min(concurrency, deliverables.length) }, () => worker()),
    );
  }

  const manifest = writeManifest(outDir);
  console.log(
    `video: ${manifest.renders.length} draft render(s) in ${outDir} (${deliverables.length} built this run). Status: ${PUBLISH_STATUS.default}.`,
  );
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
