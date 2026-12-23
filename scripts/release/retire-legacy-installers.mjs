// Retires legacy full installers from published GitHub releases: old Penny-Setup-*.exe (NSIS) and
// *.dmg assets. Thin installer assets (Penny-<version>-installer-*) are left untouched.
//   node scripts/release/retire-legacy-installers.mjs            # dry run
//   node scripts/release/retire-legacy-installers.mjs --apply    # delete matching assets
import { execFileSync } from "node:child_process";
import process from "node:process";

const REPO = process.env.PENNY_REPO || "Sergey-Bar/Penny";
const APPLY = process.argv.includes("--apply");
const LEGACY = [/^Penny-Setup-.*\.exe$/i, /\.dmg$/i];

function token() {
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  try {
    return execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim();
  } catch {
    throw new Error("Set GH_TOKEN or log in with gh auth login");
  }
}
const auth = token();
async function api(path, init = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${auth}`,
      "user-agent": "Penny-release-maintenance",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path}: HTTP ${res.status}`);
  return res.status === 204 ? null : res.json();
}

let page = 1;
let matched = 0;
let deleted = 0;
const seen = [];
while (true) {
  const releases = await api(`/repos/${REPO}/releases?per_page=100&page=${page}`);
  if (!Array.isArray(releases) || releases.length === 0) break;
  for (const release of releases) {
    for (const asset of release.assets ?? []) {
      if (!LEGACY.some((pattern) => pattern.test(asset.name))) continue;
      matched++;
      seen.push(`${release.tag_name}: ${asset.name}`);
      if (APPLY) {
        await api(`/repos/${REPO}/releases/assets/${asset.id}`, { method: "DELETE" });
        deleted++;
        console.log(`deleted ${release.tag_name}: ${asset.name}`);
      }
    }
  }
  if (releases.length < 100) break;
  page++;
}
if (!APPLY) {
  for (const line of seen) console.log(`would delete ${line}`);
  console.log(`retire-legacy-installers: ${matched} legacy asset(s) found (dry run; pass --apply)`);
} else {
  console.log(`retire-legacy-installers: deleted ${deleted}/${matched} legacy asset(s)`);
}
