// GitHub numbers (stars, latest version, downloads) for every [data-gh-stats] box, and the contributor list.
// They come from assets/github.json, a snapshot the site build writes: this page never calls GitHub.
// The markup already carries a snapshot, so a failed read leaves it in place.
const boxes = document.querySelectorAll("[data-gh-stats]");
let pending;
const github = () =>
  (pending ??= fetch(new URL("assets/github.json", import.meta.url)).then((response) => {
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  }));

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
  const data = await github();
  renderStats({ stars: data.stars, version: data.latest.tag_name, downloads: data.downloads });
}

if (boxes.length) loadStats().catch(() => {}); // no numbers beats wrong numbers

// Contributors: the list in the page is the build's; this renders the newer one from the snapshot file, so a new
// contributor shows up without a page rebuild.
const people = document.querySelector("[data-contributors]");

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
      src: new URL(contributor.avatar, import.meta.url).href, // a path from the site root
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
  renderPeople((await github()).contributors);
}

if (people) loadPeople().catch(() => {}); // the snapshot in the page stays
