// What's New version switcher: keeps every release in the HTML for no-JS and search, hides all but the active
// panel when JS runs, updates the URL hash, and supports clicks, arrow keys, Home/End and back/forward.
const root = document.querySelector("[data-whats-new]");
if (root) {
  const tabs = [...root.querySelectorAll("[data-wn-version-tab]")];
  const panels = [...root.querySelectorAll("[data-wn-release]")];
  const versions = tabs.map((tab) => tab.dataset.version);
  const latest =
    tabs.find((tab) => tab.getAttribute("aria-selected") === "true")?.dataset.version ??
    versions[0];
  const panelFor = (version) => panels.find((panel) => panel.dataset.version === version) ?? null;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let active = latest;

  const setActive = (version, { push = false, focus = false, scroll = false } = {}) => {
    if (!versions.includes(version)) return false;
    active = version;
    for (const tab of tabs) {
      const on = tab.dataset.version === version;
      tab.setAttribute("aria-selected", on ? "true" : "false");
      if (on) tab.setAttribute("aria-current", "true");
      else tab.removeAttribute("aria-current");
      tab.tabIndex = on ? 0 : -1;
      tab.classList.toggle("is-active", on);
    }
    for (const panel of panels) panel.hidden = panel.dataset.version !== version;
    if (push) history.pushState(null, "", `#v-${version}`);
    const panel = panelFor(version);
    if (focus) {
      panel?.querySelector("h2")?.focus({ preventScroll: true });
      if (scroll && panel)
        panel.scrollIntoView({
          behavior: reducedMotion.matches ? "auto" : "smooth",
          block: "start",
        });
    }
    return true;
  };

  const versionFromHash = () => {
    const match = location.hash.match(/^#v-(.+)$/);
    if (!match) return null;
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return null;
    }
  };

  const syncFromLocation = ({ focus = true, scroll = true } = {}) => {
    const version = versionFromHash();
    if (version && versions.includes(version)) {
      if (version === active && !focus) return;
      setActive(version, { focus, scroll });
      return;
    }
    if (version) history.replaceState(null, "", `${location.pathname}${location.search}`);
    setActive(latest, { focus: false, scroll: false });
  };

  for (const tab of tabs) {
    tab.addEventListener("click", () =>
      setActive(tab.dataset.version, { push: true, focus: true, scroll: true }),
    );
    tab.addEventListener("keydown", (event) => {
      const index = versions.indexOf(tab.dataset.version);
      let next = null;
      if (event.key === "ArrowDown" || event.key === "ArrowRight")
        next = (index + 1) % versions.length;
      else if (event.key === "ArrowUp" || event.key === "ArrowLeft")
        next = (index - 1 + versions.length) % versions.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = versions.length - 1;
      if (next === null) return;
      event.preventDefault();
      const version = versions[next];
      setActive(version, { push: true, focus: false, scroll: true });
      tabs[next]?.focus({ preventScroll: true });
    });
  }

  window.addEventListener("popstate", () => syncFromLocation());
  window.addEventListener("hashchange", () => syncFromLocation());

  const initial = versionFromHash();
  if (initial && versions.includes(initial)) {
    setActive(initial, { focus: false });
    panelFor(initial)?.scrollIntoView({ block: "start" });
  } else {
    if (initial) history.replaceState(null, "", `${location.pathname}${location.search}`);
    setActive(latest, { focus: false });
  }
}
