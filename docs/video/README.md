# Penny video studio

Implementation of the **Penny Video Content Plan** (`.kilo/plans/1797849431521-penny-video-content-plan.md`).

This folder turns the plan into a repeatable, guarded draft pipeline. It does not publish anything:
every render is marked `internal-draft-pending-approval` until the four gates in
[approvals.md](approvals.md) are signed by a person outside the build.

## What is implemented

| Piece | File | Purpose |
| --- | --- | --- |
| Master slate | `scripts/video/slate.mjs` | All 23 video ids/files, lengths, aspects, priorities, roles and voices from the plan. Stable naming is enforced, not typed per run. |
| Claims and qualifiers | `scripts/video/claims.mjs` | Never-use list, negation allowance, mandatory qualifiers, topic triggers, demo badge, full disclaimer and stable links. |
| P0 scene scripts | `scripts/video/scenes/m*.mjs` | Hebrew + English scripts, on-screen supers, captions and visual directions for the recommended first wave: M01, M02, M12, M13, M14, M18, M20. |
| Demo shot kit | `scripts/video/capture-shots.mjs` | Captures real product screens from the read-only demo, pinned to one release and one day, as WebP stills plus `shotlog.json` with sha256 checksums. |
| Renderer | `scripts/video/render.mjs` | Draws deterministic frames in Chromium, encodes VP9/WebM at 25 fps with Playwright's FFmpeg, writes posters, burned-in captions, VTT and SRT, and a manifest. |
| Claims cards | `scripts/video/claims-card.mjs` | One review page per produced video under `docs/video/claims-cards/`. |
| Checker | `scripts/video/check.mjs` | Claims, slate, durations, links, version-free filenames, shot kit hashes, manifest consistency, and optional P0 render coverage. |
| Draft renders | `docs/video/renders/` | Generated masters, posters, captions, per-file entries and `manifest.json`. Drafts only. |

## Commands

```bash
# 1. Check the data and guardrails (fast, no browser)
node scripts/video/check.mjs

# 2. Capture fresh source screens from a pinned demo (separate terminal)
#    Use an isolated checkout if the working tree is being edited concurrently.
PENNY_DEMO_PORT=3100 PENNY_DEMO_NOW=2026-12-21 npm run demo:readonly
PENNY_DEMO_NOW=2026-12-21 node scripts/video/capture-shots.mjs http://127.0.0.1:3100

# 3. Generate claims cards after script or qualifier changes
node scripts/video/claims-card.mjs

# 4. Render one draft, or the P0 wave
node scripts/video/render.mjs --id M01 --locale he --aspect 16:9
node scripts/video/render.mjs --all --locales he,en --aspects 16:9 --concurrency 4
node scripts/video/render.mjs --all --locales he,en --aspects 9:16 --only M01,M20 --concurrency 4
node scripts/video/render.mjs --all --full --locales he,en --concurrency 4

# 5. Verify that the required P0 drafts exist and match the manifest
node scripts/video/check.mjs --renders
```

Useful flags: `--force` re-renders files that already exist; `--serial` runs one job at a time;
`--debug` prints layout metrics for text fitting.

## Naming and delivery shapes

`<FILE>-<locale>-<aspect>.<ext>`:

- `PEN-WEB-HERO-15-he-16x9.webm` — 1920×1080, 25 fps, VP9, silent, burned-in captions.
- `PEN-WEB-HERO-15-en-9x16.webm` — 1080×1920.
- Matching `-poster.webp`, `.he.vtt` / `.en.vtt`, `.he.srt` / `.en.srt`, `.entry.json`.
- `manifest.json` lists every render with status, gates, qualifiers, disclaimer, sources, checksum and elapsed time.

The renderer never uses a versioned download URL or hardcoded installer filename. Download links are
always `https://github.com/Sergey-Bar/Penny/releases/latest`; the demo link is the stable Render URL.
Installer file chips use the placeholder form `Penny-Setup-<version>.exe`.

## Guardrails enforced automatically

- **Never-use list:** bank-grade, military-grade, 256-bit, end-to-end encrypted, anonymous, GDPR
  compliant, ISO 27001 certified, guaranteed returns, risk-free, 100% accurate, money-safe or insured
  wording, free forever, unlimited, "install in seconds", and Penny presented as a financial advisor,
  portfolio manager or licensed service. Negated statements such as "not financial advice" pass.
- **Mandatory qualifiers:** demo-data badge on every product-UI scene; AI requires setup; bank
  connections are beta with a preview before saving; forecast and savings wording is based on entered
  data; read-only states its scope; unsigned installer warning; tax/benefit figures carry a year and
  source; full locale disclaimer on the closing scene.
- **Topic triggers:** if a script mentions AI, opens banking, preview, read-only, savings, tax/benefit
  figures, an unsigned installer or a beta bank connection, the production must declare the matching
  qualifier or the check fails.
- **Stable links:** `releases/download/...`, `download-ver`, `softwareVersion`, local URLs and
  hardcoded versioned installer names fail the check.
- **Demo only:** `shotlog.json` must be marked `demo: true` with a pinned day and release, and every
  shot hash is rechecked against the files.

## Current draft state

- Source pin: demo app release **3.5.0**, pinned day **2026-12-21**, light theme, 1440×900 demo
  household from the read-only demo. See `scripts/video/shots/shotlog.json`.
- Draft renders are **silent**. The plan requires human Hebrew-first voiceover for most P0 videos and
  optional music; synthetic voice is not used. VO, music, caption-sync review and the G3 accessibility
  pass happen before publish.
- WebM (VP9) is always produced. MP4/H.264 fallback is produced when a system `ffmpeg` with libx264 is
  available (`FFMPEG` or `PATH`); Playwright's bundled FFmpeg does not ship an MP4 muxer. When absent,
  each entry records `mp4: null` with the reason.
- Website `tour-he.webm` / `tour-en.webm` are intentionally untouched. The plan says to replace them
  only with a reviewed replacement, and no gate is signed yet.
- Nothing is published to the website, YouTube, TikTok or social by this pipeline. Use the claims card
  and [approvals.md](approvals.md) for the G1–G4 review before exporting or embedding a render.
