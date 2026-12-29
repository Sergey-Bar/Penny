// Release contract: the package version, CHANGELOG, lockfile, roadmap and website downloads must
// agree before a tag can ship. `--notes` prints the exact CHANGELOG section the release workflow
// publishes, so there is no second notes file to drift.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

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

const websiteFiles = [];
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (entry.name.endsWith(".html")) websiteFiles.push(file);
  }
};
walk(path.join(root, "website"));
const officialInstallers = {
  win: "Penny-Installer-win32-x64.exe",
  deb: "Penny-Installer-linux-x64.deb",
  linux: "Penny-Installer-linux-x64.tar.gz",
};
const officialUrls = new Set(
  Object.values(officialInstallers).map(
    (name) => `https://github.com/Sergey-Bar/Penny/releases/latest/download/${name}`,
  ),
);
const checksumsUrl = "https://github.com/Sergey-Bar/Penny/releases/latest/download/SHA256SUMS.txt";
let stableDownloads = 0;
const seenInstallers = new Set();
for (const file of websiteFiles) {
  const html = fs.readFileSync(file, "utf8");
  if (/releases\/download\/v\d/.test(html))
    fail(`${path.relative(root, file)} uses a versioned release URL; use releases/latest`);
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
  for (const match of html.matchAll(/<a\b[^>]*data-download-file="([^"]+)"[^>]*>/g)) {
    const tag = match[0];
    const kind = match[1];
    const href = /href="([^"]*)"/.exec(tag)?.[1] ?? "";
    if (!href || href === "#" || /^javascript:/i.test(href) || href.endsWith("/releases/latest"))
      fail(`${path.relative(root, file)} has a ${kind} download link that depends on JavaScript`);
    const expected = kind === "checksums" ? checksumsUrl : null;
    const official =
      expected ??
      `https://github.com/Sergey-Bar/Penny/releases/latest/download/${officialInstallers[kind] ?? ""}`;
    if (kind !== "checksums" && !officialUrls.has(official))
      fail(`${path.relative(root, file)} has an unknown download kind: ${kind}`);
    if (href !== official)
      fail(`${path.relative(root, file)} ${kind} link must be ${official}, got ${href}`);
    if (kind !== "checksums") seenInstallers.add(officialInstallers[kind]);
    stableDownloads += 1;
  }
}
for (const name of Object.values(officialInstallers)) {
  if (!seenInstallers.has(name)) fail(`website is missing the stable installer link ${name}`);
}
if (stableDownloads === 0) fail("website has no stable installer download links");
if (!websiteFiles.some((file) => fs.readFileSync(file, "utf8").includes("data-release-version")))
  fail("website has no data-release-version label");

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
    fail(`${path.relative(root, file)} uses a versioned release URL; use releases/latest`);
  if (/Penny-\d+\.\d+\.\d+-installer-/.test(text))
    fail(`${path.relative(root, file)} names a versioned installer asset`);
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
];
for (const file of requiredReleaseFiles) {
  if (!fs.existsSync(path.join(root, file))) fail(`thin installer checks: missing ${file}`);
}
const releaseWorkflow = fs.readFileSync(path.join(root, ".github/workflows/release.yml"), "utf8");
for (const needle of [
  "update-manifest.json",
  "PENNY_UPDATE_SIGNING_KEY",
  "cargo test --manifest-path launcher/Cargo.toml",
  "Penny-Installer-win32-x64.exe",
  "Penny-Installer-linux-x64.deb",
  "Penny-Installer-linux-x64.tar.gz",
  "dpkg-deb",
  "verify-release.mjs",
  "--draft",
  "thin-installers-*",
]) {
  if (!releaseWorkflow.includes(needle))
    fail(`thin installer checks: release workflow is missing ${needle}`);
}
if (
  /Penny-Setup-|\.dmg|macos-latest|macos-1|darwin|PENNY_DB_SCHEMA_MAX|Penny-\$v-installer-/.test(
    releaseWorkflow,
  )
)
  fail(
    "thin installer checks: release workflow still publishes a legacy/macOS asset or passes a DB schema default",
  );
const thinAssets = fs.readFileSync(path.join(root, "scripts/release/assets.mjs"), "utf8");
if (!thinAssets.includes("THIN_INSTALLER_NAME"))
  fail(
    "thin installer checks: scripts/release/assets.mjs does not define the canonical installer name",
  );
for (const name of Object.values(officialInstallers)) {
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
for (const name of Object.values(officialInstallers)) {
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
  console.log(`release contract ok: v${version}, ${stableDownloads} stable download links`);
}
