// Search for the documentation hub. The index is built by scripts/site/build-pages.mjs into assets/docs-index.json.
// Loads on first focus, filters in the page, and keeps the keyboard path short: type, arrows, Enter, Escape.
const input = document.querySelector("[data-docs-search]");
const results = document.querySelector("[data-docs-results]");
const status = document.querySelector("[data-docs-status]");

if (input && results) {
  const lang = document.documentElement.lang || "he";
  const labels = {
    results: results.dataset.resultsLabel || "Results",
    empty: results.dataset.emptyLabel || "No results.",
    searching: results.dataset.searchingLabel || "Searching…",
  };
  let pages = null;
  let loading = null;
  let timer = 0;

  const normal = (text) =>
    String(text ?? "")
      .toLocaleLowerCase()
      .replace(/[\u0591-\u05C7]/g, "")
      .trim();

  const load = () => {
    if (pages) return Promise.resolve(pages);
    if (!loading) {
      loading = fetch(new URL("docs-index.json", import.meta.url), { credentials: "same-origin" })
        .then((res) => {
          if (!res.ok) throw new Error(String(res.status));
          return res.json();
        })
        .then((data) => {
          pages = (data.pages ?? data).filter((p) => p.lang === lang);
          return pages;
        })
        .catch(() => {
          pages = [];
          return pages;
        })
        .finally(() => {
          loading = null;
        });
    }
    return loading;
  };

  const tokenize = (query) =>
    normal(query)
      .split(/\s+/)
      .filter((t) => t.length > 1 || /[\u0590-\u05FF]/.test(t));

  const score = (page, tokens) => {
    const title = normal(page.title);
    const rest = normal([page.section, page.desc, ...(page.headings ?? [])].join(" "));
    let total = 0;
    for (const token of tokens) {
      const inTitle = title.includes(token);
      const inRest = rest.includes(token);
      if (!inTitle && !inRest) return 0;
      total += (inTitle ? 6 : 0) + (inRest ? 2 : 0);
      if (title.startsWith(token)) total += 4;
    }
    return total;
  };

  const mark = (text, tokens) => {
    const lower = text.toLocaleLowerCase();
    const parts = [];
    let last = 0;
    const hits = [];
    for (const token of tokens) {
      let at = lower.indexOf(token, last);
      while (at !== -1) {
        hits.push([at, at + token.length]);
        at = lower.indexOf(token, at + token.length);
      }
    }
    hits.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    for (const [start, end] of hits) {
      if (start < last) continue;
      if (start > last) parts.push(document.createTextNode(text.slice(last, start)));
      const el = document.createElement("mark");
      el.textContent = text.slice(start, end);
      parts.push(el);
      last = end;
    }
    if (last < text.length) parts.push(document.createTextNode(text.slice(last)));
    return parts;
  };

  const close = () => {
    results.hidden = true;
    results.replaceChildren();
  };

  const show = (list, tokens) => {
    results.replaceChildren();
    if (!list.length) {
      close();
      status.textContent = labels.empty;
      return;
    }
    for (const page of list) {
      const link = document.createElement("a");
      link.className = "dx-result";
      link.href = page.url;
      const section = document.createElement("span");
      section.textContent = page.section;
      const title = document.createElement("strong");
      title.append(...mark(page.title, tokens));
      const desc = document.createElement("small");
      desc.append(...mark(page.desc, tokens));
      link.append(section, title, desc);
      results.append(link);
    }
    results.hidden = false;
    status.textContent = `${list.length} · ${labels.results}`;
  };

  const run = async () => {
    const query = input.value.trim();
    if (!query) {
      close();
      status.textContent = "";
      return;
    }
    const tokens = tokenize(query);
    if (!tokens.length) {
      close();
      status.textContent = "";
      return;
    }
    if (!pages) status.textContent = labels.searching;
    const all = await load();
    const list = all
      .map((page) => ({ page, score: score(page, tokens) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.page.title.localeCompare(b.page.title))
      .slice(0, 20)
      .map((x) => x.page);
    show(list, tokens);
  };

  const debounce = () => {
    clearTimeout(timer);
    timer = window.setTimeout(run, 110);
  };

  input.addEventListener("focus", () => void load());
  input.addEventListener("input", debounce);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      input.value = "";
      close();
      status.textContent = "";
      return;
    }
    if (event.key === "ArrowDown") {
      const first = results.querySelector("a");
      if (first) {
        event.preventDefault();
        first.focus();
      }
    }
    if (event.key === "Enter" && !results.hidden) {
      const first = results.querySelector("a");
      if (first) {
        event.preventDefault();
        first.click();
      }
    }
  });
  results.addEventListener("keydown", (event) => {
    const links = [...results.querySelectorAll("a")];
    const at = links.indexOf(document.activeElement);
    if (event.key === "ArrowDown" && at > -1 && at < links.length - 1) {
      event.preventDefault();
      links[at + 1].focus();
    } else if (event.key === "ArrowUp" && at > 0) {
      event.preventDefault();
      links[at - 1].focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      input.focus();
      close();
      status.textContent = "";
    }
  });
  document.addEventListener("click", (event) => {
    if (!results.contains(event.target) && event.target !== input) close();
  });
}
