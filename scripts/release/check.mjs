// Release contract: the package version, CHANGELOG, lockfile, roadmap, canonical installer location
// and website downloads must agree before a tag can ship. `--notes` prints the exact CHANGELOG
// section the release workflow publishes, so there is no second notes file to drift.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { INSTALLER_RELEASE_TAG, INSTALLER_RELEASE_URL, officialInstallerNames } from "./assets.mjs";

const root = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = String(pkg.version);
const errors = [];
const fail = (message) => errors.push(message);

const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const changelog = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8");
const heading = new RegExp(`^## \\[${escape(version)}\\] - \\d{4}-\\d{2}-\\d{2}$`, "m");
if (!heading.test(changelog)) {
  fail(`CHANGELOG.md has no "## [${version}] - YYYY-MM-DD" section`);
}
const start = changelog.search(heading);
let section = "";
if (start >= 0) {
  const rest = changelog.slice(start);
  const next = rest.slice(1).search(/^## \[/m);
  section = (next >= 0 ? rest.slice(0, next + 1) : rest).trimEnd();
  const body = section.split("\n").slice(1).join("\n").trim();
  if (!body) fail(`CHANGELOG.md section for ${version} is empty`);
}

const lock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));
if (lock.version !== version || lock.packages?.[""]?.version !== version) {
  fail(`package-lock.json is not at ${version}; run npm install --package-lock-only`);
}
const sonar = fs.readFileSync(path.join(root, "sonar-project.properties"), "utf8");
if (!sonar.includes(`sonar.projectVersion=${version}`)) {
  fail(`sonar-project.properties is not at ${version}`);
}
const roadmap = fs.readFileSync(path.join(root, "ROADMAP.md"), "utf8");
const roadmapVersion = /^\*\*Version:\*\* `([^`]+)`/m.exec(roadmap)?.[1];
if (roadmapVersion && roadmapVersion !== version) {
  fail(`ROADMAP.md says ${roadmapVersion}, package says ${version}`);
}
const roadmapHe = fs.readFileSync(path.join(root, "ROADMAP.he.md"), "utf8");
const roadmapHeVersion = /^\*\*גרסה:\*\* `([^`]+)`/m.exec(roadmapHe)?.[1];
if (roadmapHeVersion && roadmapHeVersion !== version) {
  fail(`ROADMAP.he.md says ${roadmapHeVersion}, package says ${version}`);
}

// Current-version statements outside the root package must move with a release.
const versionStatements = [
  ["README.md", `גרסת ה-release candidate הנוכחית היא \`${version}\``],
  ["README.en.md", `the current release candidate is \`${version}\``],
  ["docs/v3/status.md", `Current release candidate:** \`${version}\``],
];
for (const [file, statement] of versionStatements) {
  const text = fs.readFileSync(path.join(root, file), "utf8");
  if (!text.includes(statement)) fail(`${file} does not state: ${statement}`);
}

for (const file of ["CHANGELOG.he.md", "CHANGELOG.ru.md"]) {
  const text = fs.readFileSync(path.join(root, file), "utf8");
  if (!new RegExp(`^## \\[${escape(version)}\\] - \\d{4}-\\d{2}-\\d{2}$`, "m").test(text))
    fail(`${file} has no "## [${version}] - YYYY-MM-DD" section`);
}

// Markdown links into the internal plan folder must point at a tracked file.
const markdownFiles = [];
const walkMarkdown = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walkMarkdown(file);
    else if (entry.name.endsWith(".md")) markdownFiles.push(file);
  }
};
for (const file of ["README.md", "README.en.md", "ROADMAP.md", "ROADMAP.he.md"])
  markdownFiles.push(path.join(root, file));
walkMarkdown(path.join(root, "docs"));
for (const file of markdownFiles) {
  const text = fs.readFileSync(file, "utf8");
  for (const match of text.matchAll(/\.kilo\/plans\/[A-Za-z0-9._-]+\.md/g)) {
    if (!fs.existsSync(path.join(root, match[0])))
      fail(`${path.relative(root, file)} references missing plan ${match[0]}`);
  }
}

const directInstallerUrl =
  /https:\/\/github\.com\/Sergey-Bar\/Penny\/releases\/(?:latest\/)?download\/(?:Penny-Installer-[^"' )<]+|SHA256SUMS\.txt)/g;

// README: one canonical download link, an explicit count block, no direct asset links.
for (const file of ["README.md", "README.en.md"]) {
  const text = fs.readFileSync(path.join(root, file), "utf8");
  if (!text.includes(INSTALLER_RELEASE_URL))
    fail(`${file} does not link the canonical installer page ${INSTALLER_RELEASE_URL}`);
  if (!text.includes("<!-- installer-downloads:start -->"))
    fail(`${file} is missing the generated installer-downloads count block`);
  if (file === "README.md" && !text.includes("הורדות מתקין (לא התקנות)"))
    fail("README.md does not label the count as installer downloads (not installs)");
  if (file === "README.en.md" && !text.includes("Installer downloads (not installs)"))
    fail("README.en.md does not label the count as installer downloads (not installs)");
  for (const match of text.matchAll(directInstallerUrl)) {
    fail(`${file} links a direct installer asset URL: ${match[0]}; use ${INSTALLER_RELEASE_URL}`);
  }
}

const websiteFiles = [];
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (entry.name.endsWith(".html")) websiteFiles.push(file);
  }
};
walk(path.join(root, "website"));
let canonicalLinks = 0;
let localeCanonical = { he: false, en: false, ru: false, fr: false };
for (const file of websiteFiles) {
  const html = fs.readFileSync(file, "utf8");
  if (/releases\/download\/v\d/.test(html))
    fail(`${path.relative(root, file)} uses a versioned release URL`);
  if (/<bdi class="download-ver"[^>]*>\s*v\d/.test(html))
    fail(`${path.relative(root, file)} hardcodes the download version`);
  if (/"softwareVersion"\s*:/.test(html))
    fail(`${path.relative(root, file)} hardcodes softwareVersion in JSON-LD`);
  if (/Penny-Setup-\d+\.\d+\.\d+\.exe/.test(html))
    fail(`${path.relative(root, file)} names a versioned installer in copy`);
  if (/Penny-\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?-installer-/.test(html))
    fail(`${path.relative(root, file)} links a versioned installer name; use stable names`);
  if (/data-os="mac"|data-download-file="mac-(?:arm64|x64)"/.test(html))
    fail(`${path.relative(root, file)} still offers a macOS download option`);
  if (html.includes("releases/latest/download/"))
    fail(`${path.relative(root, file)} links a direct release asset; use ${INSTALLER_RELEASE_URL}`);
  if (html.includes("releases/download/"))
    fail(`${path.relative(root, file)} links a direct release asset; use ${INSTALLER_RELEASE_URL}`);
  if (html.includes(INSTALLER_RELEASE_URL)) {
    canonicalLinks += 1;
    const rel = path.relative(path.join(root, "website"), file).replace(/\\/g, "/");
    if (rel.startsWith("en/")) localeCanonical.en = true;
    else if (rel.startsWith("ru/")) localeCanonical.ru = true;
    else if (rel.startsWith("fr/")) localeCanonical.fr = true;
    else localeCanonical.he = true;
  }
  for (const match of html.matchAll(/<a\b[^>]*data-download-file="([^"]+)"[^>]*>/g)) {
    const tag = match[0];
    const kind = match[1];
    const href = /href="([^"]*)"/.exec(tag)?.[1] ?? "";
    if (!href || href === "#" || /^javascript:/i.test(href))
      fail(`${path.relative(root, file)} has a ${kind} download link that depends on JavaScript`);
    if (href !== INSTALLER_RELEASE_URL)
      fail(
        `${path.relative(root, file)} ${kind} download link must be ${INSTALLER_RELEASE_URL}, got ${href}`,
      );
  }
}
for (const [locale, present] of Object.entries(localeCanonical)) {
  if (!present) fail(`website ${locale} locale does not link the canonical installer page`);
}
if (!websiteFiles.some((file) => readFileSync(file).includes("data-release-version")))
  fail("website has no data-release-version label");
function readFileSync(file) {
  return fs.readFileSync(file, "utf8");
}

const markdownDocs = [];
const walkDoc = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walkDoc(file);
    else if (entry.name.endsWith(".md")) markdownDocs.push(file);
  }
};
for (const file of ["README.md", "README.en.md"]) markdownDocs.push(path.join(root, file));
walkDoc(path.join(root, "docs"));
for (const file of markdownDocs) {
  const text = fs.readFileSync(file, "utf8");
  if (/releases\/download\/v\d/.test(text))
    fail(`${path.relative(root, file)} uses a versioned release URL`);
  if (/Penny-\d+\.\d+\.\d+-installer-/.test(text))
    fail(`${path.relative(root, file)} names a versioned installer asset`);
  for (const match of text.matchAll(directInstallerUrl)) {
    fail(`${path.relative(root, file)} links a direct installer asset URL: ${match[0]}`);
  }
}
for (const file of ["docs/install.md", "docs/he/install.md", "docs/adr/0010-thin-installer.md"]) {
  if (!fs.readFileSync(path.join(root, file), "utf8").includes(INSTALLER_RELEASE_URL))
    fail(`${file} does not document the canonical installer page ${INSTALLER_RELEASE_URL}`);
}

// thin installer checks: the signed manifest, component builder and Rust launcher must ship.
const requiredReleaseFiles = [
  "scripts/release/manifest.mjs",
  "scripts/release/components.mjs",
  "scripts/release/verify-release.mjs",
  "launcher/Cargo.toml",
  "launcher/src/manifest.rs",
  "launcher/src/archive.rs",
  "launcher/src/state.rs",
  "launcher/src/uninstall.rs",
  "launcher/src/self_update.rs",
  "launcher/src/install.rs",
  "desktop/launcher-control.cjs",
  ".github/workflows/installer-release.yml",
];
for (const file of requiredReleaseFiles) {
  if (!fs.existsSync(path.join(root, file))) fail(`thin installer checks: missing ${file}`);
}
const releaseWorkflow = fs.readFileSync(path.join(root, ".github/workflows/release.yml"), "utf8");
for (const needle of [
  "update-manifest.json",
  "PENNY_UPDATE_SIGNING_KEY",
  "cargo test --manifest-path launcher/Cargo.toml",
  "verify-release.mjs",
  "--draft",
  "components-*",
]) {
  if (!releaseWorkflow.includes(needle)) fail(`release workflow is missing ${needle}`);
}
// Application releases publish components, manifest, signatures, checksums and SBOM only. The smoke
// job may exercise the fixed installer release, but no installer may be built, packaged or uploaded.
for (const forbidden of [
  "--bin penny-installer",
  "Penny-Installer-win32-x64.exe",
  "Penny-Installer-linux-x64.deb",
  "Penny-Installer-linux-x64.tar.gz",
  "thin-installers-",
  "dpkg-deb --build",
]) {
  if (releaseWorkflow.includes(forbidden))
    fail(`application release workflow must not build or publish the installer (${forbidden})`);
}
if (
  /Penny-Setup-|\.dmg|macos-latest|macos-1|darwin|PENNY_DB_SCHEMA_MAX|Penny-\$v-installer-/.test(
    releaseWorkflow,
  )
)
  fail("release workflow still publishes a legacy/macOS asset or passes a DB schema default");

const installerWorkflow = fs.readFileSync(
  path.join(root, ".github/workflows/installer-release.yml"),
  "utf8",
);
for (const needle of [
  "workflow_dispatch",
  "installer-v1",
  "PENNY_UPDATE_SIGNING_KEY",
  "cargo test --manifest-path launcher/Cargo.toml",
  "Penny-Installer-win32-x64.exe",
  "Penny-Installer-linux-x64.deb",
  "Penny-Installer-linux-x64.tar.gz",
  "dpkg-deb",
  "verify-release.mjs --installer",
  "--latest=false",
  "environment: installer-release",
]) {
  if (!installerWorkflow.includes(needle)) fail(`installer release workflow is missing ${needle}`);
}
if (/--latest(?:\s|$)/.test(installerWorkflow.replaceAll("--latest=false", "")))
  fail("installer release workflow must publish with --latest=false");
if (/Penny-Setup-|\.dmg|macos-latest|macos-1|darwin/.test(installerWorkflow))
  fail("installer release workflow still references a legacy or macOS asset");

const thinAssets = fs.readFileSync(path.join(root, "scripts/release/assets.mjs"), "utf8");
for (const needle of ["THIN_INSTALLER_NAME", "INSTALLER_RELEASE_TAG", "INSTALLER_RELEASE_URL"]) {
  if (!thinAssets.includes(needle))
    fail(`thin installer checks: scripts/release/assets.mjs is missing ${needle}`);
}
if (!thinAssets.includes(`"${INSTALLER_RELEASE_TAG}"`))
  fail("thin installer checks: assets.mjs does not define the installer-v1 tag");
for (const name of officialInstallerNames()) {
  if (!thinAssets.includes(name))
    fail(`thin installer checks: scripts/release/assets.mjs is missing ${name}`);
}
const siteScript = fs.readFileSync(path.join(root, "website/site.js"), "utf8");
if (/Penny-Setup-|\.dmg|darwin|mac-arm64|mac-x64/.test(siteScript))
  fail("thin installer checks: website/site.js still references a legacy or macOS installer asset");
if (/\.href\s*=\s*(?!["'`])|browser_download_url/.test(siteScript))
  fail("thin installer checks: website/site.js must not construct or replace download URLs");
if (/Penny-\$\{[^}]*\}/.test(siteScript))
  fail("thin installer checks: website/site.js must not build versioned installer names");
if (/releases\/(?:latest\/)?download\//.test(siteScript))
  fail("thin installer checks: website/site.js must not build direct release asset URLs");
for (const name of officialInstallerNames()) {
  if (!siteScript.includes(name))
    fail(`thin installer checks: website/site.js does not know ${name}`);
}
const desktopUpdate = fs.readFileSync(path.join(root, "desktop/update.cjs"), "utf8");
if (/downloadAndRunInstaller|runInstaller\(|spawn.*installer/i.test(desktopUpdate))
  fail("thin installer checks: desktop/update.cjs still downloads or runs an installer");
if (/Penny-Setup|latest\.yml|electron-updater/i.test(desktopUpdate))
  fail("thin installer checks: desktop/update.cjs still references the legacy installer");
if (/api\.github\.com/.test(desktopUpdate))
  fail("thin installer checks: desktop/update.cjs still calls the GitHub API");
if (!/releases\/latest\/download/.test(desktopUpdate))
  fail("thin installer checks: desktop/update.cjs must read the stable latest manifest");

if (errors.length) {
  for (const error of errors) console.error(`release: ${error}`);
  process.exit(1);
}

if (process.argv.includes("--notes")) {
  process.stdout.write(`${section}\n`);
} else {
  console.log(
    `release contract ok: v${version}, canonical installer page ${INSTALLER_RELEASE_URL}, ${canonicalLinks} canonical links`,
  );
}
