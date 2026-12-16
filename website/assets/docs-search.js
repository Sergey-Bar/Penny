// Search across the knowledge base. The index is built by scripts/site/build-pages.mjs into
// assets/docs-index.json and holds reference pages, guides, individual answers and glossary terms.
// Loads on first focus, filters in the page, and keeps the keyboard path short: / or Ctrl+K, type,
// arrows, Enter, Escape.
const input = document.querySelector("[data-docs-search]");
const results = document.querySelector("[data-docs-results]");
const status = document.querySelector("[data-docs-status]");
const filters = document.querySelector("[data-docs-filters]");
const suggest = document.querySelector("[data-docs-suggestions]");

// A search result can deep-link to one question; open the details it lands on so the answer is visible.
const openHashDetails = () => {
  if (!location.hash) return;
  try {
    const target = document.querySelector(location.hash);
    if (target instanceof HTMLDetailsElement) target.open = true;
  } catch {
    // A hash that is not a valid selector is not one of ours.
  }
};

// The hub is one app shell with five panes: overview, guides, reference, answers and glossary.
// Panes are in the DOM for search and no-JS readers, but only one is shown at a time.
const tabButtons = [...document.querySelectorAll("[data-kb-tab]")];
const tabBar = document.querySelector(".kb-tabs");
const panels = [...document.querySelectorAll("[data-kb-panel]")];

const panelFor = (name) => document.getElementById(`panel-${name}`);
let activeTab = "overview";

const activate = (name, { scroll = false, hash = true } = {}) => {
  if (!panelFor(name)) return;
  const changed = name !== activeTab;
  activeTab = name;
  for (const button of tabButtons) {
    const on = button.dataset.kbTab === name;
    button.setAttribute("aria-selected", String(on));
    button.tabIndex = on ? 0 : -1;
  }
  for (const panel of panels) {
    const on = panel.dataset.kbPanel === name;
    panel.hidden = !on;
    panel.classList.toggle("is-active", on);
  }
  if (hash && changed) history.pushState(null, "", `#${name}`);
  if (scroll && tabBar) {
    const top = tabBar.getBoundingClientRect().top + window.scrollY - 64;
    window.scrollTo({ top, behavior: "smooth" });
  }
};

const fromHash = () => {
  const raw = location.hash.slice(1);
  if (!raw) {
    activate("overview", { hash: false });
    return;
  }
  const hash = decodeURIComponent(raw);
  if (hash.startsWith("faq-")) {
    activate("answers", { hash: false });
    const target = document.getElementById(hash);
    if (target instanceof HTMLDetailsElement) target.open = true;
    requestAnimationFrame(() => target?.scrollIntoView({ block: "start" }));
    return;
  }
  if (hash === "quick") {
    activate("overview", { hash: false });
    requestAnimationFrame(() =>
      document.getElementById("quick")?.scrollIntoView({ block: "start" }),
    );
    return;
  }
  if (hash === "search") return;
  if (["overview", "guides", "reference", "answers", "learn", "glossary"].includes(hash))
    activate(hash, { hash: false });
};

for (const button of tabButtons) {
  button.addEventListener("click", () =>
    activate(button.dataset.kbTab, { scroll: true, hash: true }),
  );
  button.addEventListener("keydown", (event) => {
    const at = tabButtons.indexOf(button);
    let next = null;
    if (event.key === "ArrowRight") next = tabButtons[(at + 1) % tabButtons.length];
    if (event.key === "ArrowLeft")
      next = tabButtons[(at - 1 + tabButtons.length) % tabButtons.length];
    if (event.key === "Home") next = tabButtons[0];
    if (event.key === "End") next = tabButtons[tabButtons.length - 1];
    if (!next) return;
    event.preventDefault();
    next.focus();
    activate(next.dataset.kbTab, { hash: true });
  });
}

for (const link of document.querySelectorAll("[data-kb-tab-link]")) {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    activate(link.dataset.kbTabLink, { scroll: true, hash: true });
  });
}

window.addEventListener("hashchange", () => {
  openHashDetails();
  fromHash();
});
window.addEventListener("popstate", fromHash);
if (location.hash) {
  openHashDetails();
  fromHash();
}

// The answers pane has a sticky topic rail; keep it in sync with what is on screen.
const topicLinks = [...document.querySelectorAll("[data-kb-topic-link]")];
const topicSections = [...document.querySelectorAll(".kb-answers-main .dx-topic")];
if (topicLinks.length && topicSections.length && "IntersectionObserver" in window) {
  const setCurrent = (id) => {
    for (const link of topicLinks) {
      if (link.dataset.kbTopicLink === id) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
  };
  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]) setCurrent(visible[0].target.id);
    },
    { rootMargin: "-18% 0px -68% 0px", threshold: 0 },
  );
  for (const section of topicSections) observer.observe(section);
  for (const link of topicLinks)
    link.addEventListener("click", () => setCurrent(link.dataset.kbTopicLink));
}

if (input && results) {
  const lang = document.documentElement.lang || "he";
  const labels = {
    results: results.dataset.resultsLabel || "Results",
    empty: results.dataset.emptyLabel || "No results.",
    searching: results.dataset.searchingLabel || "Searching…",
    kinds: {
      guide: results.dataset.kindGuide || "Guide",
      reference: results.dataset.kindReference || "Reference",
      answer: results.dataset.kindAnswer || "Answer",
      learn: results.dataset.kindLearn || "Article",
      calculator: results.dataset.kindCalculator || "Calculator",
      term: results.dataset.kindTerm || "Term",
      legal: results.dataset.kindLegal || "Trust & legal",
    },
  };
  let pages = null;
  let loading = null;
  let timer = 0;
  let activeKind = "all";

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
    if (page.kind === "reference") total += 1;
    if (page.kind === "guide") total += 2;
    return total;
  };

  const mark = (text, tokens) => {
    const lower = text.toLocaleLowerCase();
    const hits = [];
    for (const token of tokens) {
      let at = lower.indexOf(token);
      while (at !== -1) {
        hits.push([at, at + token.length]);
        at = lower.indexOf(token, at + token.length);
      }
    }
    hits.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    const parts = [];
    let last = 0;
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
    if (filters) filters.hidden = true;
    if (suggest) suggest.hidden = input.value.trim().length > 0;
  };

  const showFilters = (show) => {
    if (filters) filters.hidden = !show;
  };

  const show = (list, tokens) => {
    results.replaceChildren();
    showFilters(true);
    if (!list.length) {
      results.hidden = true;
      status.textContent = labels.empty;
      return;
    }
    for (const page of list) {
      const link = document.createElement("a");
      link.className = "dx-result";
      link.href = page.url;
      const top = document.createElement("span");
      const kind = document.createElement("span");
      kind.className = "dx-kind";
      kind.textContent = page.kindLabel || labels.kinds[page.kind] || "";
      const section = document.createElement("span");
      section.className = "dx-result-section";
      section.textContent = page.section || "";
      top.append(kind, section);
      const title = document.createElement("strong");
      title.append(...mark(page.title, tokens));
      const desc = document.createElement("small");
      desc.append(...mark(page.desc, tokens));
      link.append(top, title, desc);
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
    showFilters(true);
    if (!pages) status.textContent = labels.searching;
    const all = await load();
    const list = all
      .filter((page) => activeKind === "all" || page.kind === activeKind)
      .map((page) => ({ page, score: score(page, tokens) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.page.title.localeCompare(b.page.title))
      .slice(0, 30)
      .map((x) => x.page);
    show(list, tokens);
  };

  const debounce = () => {
    clearTimeout(timer);
    timer = window.setTimeout(run, 110);
  };

  const focusSearch = () => {
    input.focus();
    input.select();
  };

  input.addEventListener("focus", () => void load());
  input.addEventListener("input", () => {
    if (suggest) suggest.hidden = input.value.trim().length > 0;
    debounce();
  });
  if (suggest)
    suggest.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-docs-suggest]");
      if (!button) return;
      input.value = button.dataset.docsSuggest || "";
      suggest.hidden = true;
      void run();
      input.focus();
    });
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
      focusSearch();
      close();
      status.textContent = "";
    }
  });
  if (filters) {
    filters.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-docs-filter]");
      if (!button) return;
      activeKind = button.dataset.docsFilter || "all";
      for (const item of filters.querySelectorAll("button[data-docs-filter]"))
        item.setAttribute("aria-pressed", String(item === button));
      void run();
    });
  }
  document.addEventListener("click", (event) => {
    if (
      !results.contains(event.target) &&
      !(filters && filters.contains(event.target)) &&
      event.target !== input
    )
      close();
  });
  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const typing =
      target instanceof HTMLElement &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable);
    if (
      (event.key === "/" && !typing) ||
      ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k")
    ) {
      event.preventDefault();
      focusSearch();
    }
  });
  // WebSite SearchAction and shareable links: docs.html?q=... opens with the query already running.
  const initialQuery = new URLSearchParams(location.search).get("q");
  if (initialQuery) {
    input.value = initialQuery;
    if (suggest) suggest.hidden = true;
    void run();
  }
}
