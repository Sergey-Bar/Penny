// Live GitHub numbers (stars and latest version) for every [data-gh-stats] box on the page.
// Downloads count installer files only (.exe and .dmg) across every release.
// The page ships a snapshot. The cached copy is rendered immediately, then revalidated. A hard reload always
// revalidates, so a stale tab or a cached GitHub response cannot leave the site on older numbers.
const REPO = "Sergey-Bar/Penny";
const KEY = "penny-gh-stats-v2";
const CACHE_MS = 2 * 60 * 1000;
const boxes = document.querySelectorAll("[data-gh-stats]");
// Coding agents commit under ordinary user accounts, so GitHub lists them as people. They are not contributors here.
const AI_ACCOUNTS = new Set([
  "claude",
  "copilot",
  "codex",
  "cursoragent",
  "devin-ai-integration",
  "google-labs-jules",
  "openhands-agent",
  "sweep-ai",
  "aider",
]);

const isReload = (() => {
  try {
    return performance.getEntriesByType("navigation")[0]?.type === "reload";
  } catch {
    return false;
  }
})();

function read(key) {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "null");
    return value && typeof value.at === "number" ? value : null;
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function fresh(path) {
  const separator = path.includes("?") ? "&" : "?";
  return `https://api.github.com/repos/${REPO}${path}${separator}x=${Date.now()}`;
}

async function get(path) {
  const response = await fetch(fresh(path), {
    cache: "no-store",
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

function renderStats(stats) {
  const formatter = new Intl.NumberFormat(document.documentElement.lang);
  for (const box of boxes) {
    for (const el of box.querySelectorAll("[data-gh]")) {
      if (!(el.dataset.gh in stats)) continue; // filled elsewhere (the contributor count)
      const value = stats[el.dataset.gh];
      if (value == null) el.closest("li, .fact")?.remove();
      else el.textContent = typeof value === "number" ? formatter.format(value) : value;
    }
    box.hidden = false;
  }
}

async function loadStats() {
  const cached = read(KEY);
  if (cached) renderStats(cached);
  if (cached && !isReload && Date.now() - cached.at < CACHE_MS) return;

  const [repo, releases] = await Promise.allSettled([get(""), get("/releases?per_page=100")]);
  const next = { ...(cached || {}) };
  if (repo.status === "fulfilled") next.stars = repo.value.stargazers_count;
  if (releases.status === "fulfilled") {
    next.version =
      releases.value.find((release) => !release.draft && !release.prerelease)?.tag_name ?? null;
    const installers = releases.value.flatMap((release) =>
      (release.assets || []).filter((asset) => /\.(exe|dmg)$/.test(asset.name)),
    );
    // No installers in the answer means a partial response: keep the snapshot instead of showing 0.
    if (installers.length)
      next.downloads = installers.reduce((sum, asset) => sum + asset.download_count, 0);
  }
  if (repo.status !== "fulfilled" && releases.status !== "fulfilled") return; // keep cache or snapshot
  next.at = Date.now();
  write(KEY, next);
  renderStats(next);
}

if (boxes.length) loadStats().catch(() => {}); // no numbers beats wrong numbers

// Contributors: the list in the page is a snapshot; this replaces it with the current one from GitHub, so a new
// contributor shows up without a site change. Bots are left out. The cached list renders first, then revalidates;
// a hard reload always revalidates.
const people = document.querySelector("[data-contributors]");
const PEOPLE_KEY = "penny-gh-people-4";

function renderPeople(list) {
  if (!people || !list.length) return;
  const he = document.documentElement.lang.startsWith("he");
  const snapshot = new Map(
    [...people.querySelectorAll("a")].flatMap((anchor) => {
      const login = decodeURIComponent(anchor.href.split("/").pop() || "");
      const item = anchor.closest("li");
      return login && item ? [[login.toLowerCase(), item]] : [];
    }),
  );
  const seen = new Set(list.map((contributor) => contributor.login.toLowerCase()));
  const items = list.map((contributor) => {
    const item = document.createElement("li");
    const anchor = Object.assign(document.createElement("a"), {
      href: `https://github.com/${encodeURIComponent(contributor.login)}`,
    });
    const avatar = Object.assign(document.createElement("img"), {
      src: `${contributor.avatar}&s=128`,
      width: 64,
      height: 64,
      alt: "",
      loading: "lazy",
      decoding: "async",
    });
    const name = Object.assign(document.createElement("b"), { textContent: contributor.login });
    const one = contributor.count === 1;
    const num = contributor.count.toLocaleString(he ? "he" : "en");
    const count = Object.assign(document.createElement("small"), {
      textContent: he
        ? one
          ? "תרומה אחת"
          : `${num} תרומות`
        : `${num} ${one ? "contribution" : "contributions"}`,
    });
    anchor.append(avatar, name, count);
    item.append(anchor);
    return item;
  });
  // Keep a snapshot entry until GitHub's cached contributors API catches up with the merge,
  // and make the visible count match the list that is actually rendered.
  for (const [login, item] of snapshot) if (!seen.has(login)) items.push(item);
  people.replaceChildren(...items);
  for (const el of document.querySelectorAll('[data-gh="contributors"]'))
    el.textContent = items.length.toLocaleString(he ? "he" : "en");
}

async function loadPeople() {
  const cached = read(PEOPLE_KEY);
  if (cached?.list?.length) renderPeople(cached.list);
  if (cached && !isReload && Date.now() - cached.at < CACHE_MS) return;
  const response = await fetch(fresh("/contributors?per_page=100"), {
    cache: "no-store",
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!response.ok) throw new Error(String(response.status));
  const list = (await response.json())
    .filter(
      (contributor) =>
        contributor.type === "User" && !AI_ACCOUNTS.has(contributor.login.toLowerCase()),
    )
    .map((contributor) => ({
      login: contributor.login,
      avatar: contributor.avatar_url,
      count: contributor.contributions,
    }));
  if (!list.length) return;
  write(PEOPLE_KEY, { at: Date.now(), list });
  renderPeople(list);
}

if (people) loadPeople().catch(() => {}); // the snapshot in the page stays
