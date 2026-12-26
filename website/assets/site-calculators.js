// Website calculator workspace: the opening grid of every calculator, one working calculator when a card or a
// deep link (#id) is chosen, and live previews for the formulas shared with the app (calc-core.js).
import { compute } from "./calc-core.js";

const lang =
  document.documentElement.lang === "en"
    ? "en"
    : document.documentElement.lang === "ru"
      ? "ru"
      : document.documentElement.lang === "fr"
        ? "fr"
        : "he";
const money = new Intl.NumberFormat(
  lang === "he" ? "he-IL" : lang === "ru" ? "ru-RU" : lang === "fr" ? "fr-FR" : "en-US",
  {
    style: "currency",
    currency: "ILS",
    maximumFractionDigits: 0,
  },
);
const stage = document.querySelector("[data-calc-stage]");
const labels = stage
  ? {
      never: stage.dataset.never,
      over100: stage.dataset.over100,
      buy: stage.dataset.buyCheaper,
      lease: stage.dataset.leaseCheaper,
      note: stage.dataset.defaultNote,
    }
  : {};
const gridTitle = document.getElementById("calc-grid-title");

const value = (key, n) => {
  if (typeof n === "string") return n;
  if (key === "months" || key === "years") {
    if (n == null) return key === "years" ? labels.over100 : labels.never;
    return String(Math.ceil(n));
  }
  if (key === "covered" || key === "breakEven") return (Number(n) || 0).toFixed(1);
  if (key === "yield" || key === "cashOnCash" || key === "netPct")
    return `${(Number(n) || 0).toFixed(1)}%`;
  return money.format(Number.isFinite(n) ? n : 0);
};

const panelFor = (id) => {
  if (!id) return null;
  const direct = stage?.querySelector(`[data-calc-panel="${CSS.escape(id)}"]`);
  if (direct) return direct;
  const withoutPrefix = id.startsWith("calc-") ? id.slice(5) : "";
  return withoutPrefix
    ? (stage.querySelector(`[data-calc-panel="${CSS.escape(withoutPrefix)}"]`) ?? null)
    : null;
};
const buttons = [...document.querySelectorAll("[data-calc-target]")];
const panels = [...document.querySelectorAll("[data-calc-panel]")];
const backLinks = [...document.querySelectorAll("[data-calc-back]")];
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let active = null;

const read = (panel) =>
  Object.fromEntries(
    [...panel.querySelectorAll("[data-calc-field]")].map((input) => {
      const raw = Number(input.value);
      let n = Number.isFinite(raw) ? raw : Number(input.dataset.default) || 0;
      const min = input.min === "" ? -Infinity : Number(input.min);
      const max = input.max === "" ? Infinity : Number(input.max);
      if (Number.isFinite(min)) n = Math.max(min, n);
      if (Number.isFinite(max)) n = Math.min(max, n);
      return [input.dataset.calcField, n];
    }),
  );

const render = (panel) => {
  if (panel.dataset.live !== "true") return;
  const id = panel.dataset.calcPanel;
  const result = compute(id, read(panel), lang);
  const primary = result.rows[result.primary];
  const primaryEl = panel.querySelector("[data-calc-primary]");
  if (primaryEl)
    primaryEl.textContent =
      id === "leaseBuy" ? money.format(Math.abs(primary)) : value(result.primary, primary);
  for (const out of panel.querySelectorAll("[data-calc-out]"))
    out.textContent = value(out.dataset.calcOut, result.rows[out.dataset.calcOut]);
  const note = panel.querySelector("[data-calc-note]");
  if (note) {
    if (id === "leaseBuy")
      note.textContent =
        (result.note === "lease" ? labels.lease : labels.buy) +
        money.format(Math.abs(result.rows.diff));
    else if (primary == null)
      note.textContent = result.primary === "years" ? labels.over100 : labels.never;
    else note.textContent = labels.note;
  }
};

if (stage) {
  for (const panel of panels) {
    if (panel.dataset.live !== "true") continue;
    render(panel);
    for (const input of panel.querySelectorAll("[data-calc-field]"))
      input.addEventListener("input", () => render(panel));
    panel.querySelector("[data-calc-reset]")?.addEventListener("click", () => {
      for (const input of panel.querySelectorAll("[data-calc-field]"))
        input.value = input.dataset.default || "0";
      render(panel);
    });
  }

  const setPanels = (id) => {
    for (const panel of panels) panel.hidden = panel.dataset.calcPanel !== id;
  };

  const setCurrentButton = (id) => {
    for (const button of buttons) {
      if (button.dataset.calcTarget === id) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    }
  };

  const scrollTo = (el) => {
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 84;
    window.scrollTo({ top, behavior: reducedMotion.matches ? "auto" : "smooth" });
  };

  const showGrid = ({ focus = false, hash = false, scroll = false } = {}) => {
    active = null;
    document.body.classList.remove("calc-view-calculator");
    setPanels(null);
    setCurrentButton(null);
    if (hash) history.pushState(null, "", `${location.pathname}${location.search}`);
    if (focus) gridTitle?.focus({ preventScroll: true });
    if (scroll) scrollTo(gridTitle?.parentElement ?? gridTitle);
  };

  const activate = (id, { hash = false, focus = false, scroll = false } = {}) => {
    const panel = panelFor(id);
    if (!panel) return false;
    const realId = panel.dataset.calcPanel;
    const changed = realId !== active;
    active = realId;
    document.body.classList.add("calc-view-calculator");
    setPanels(realId);
    setCurrentButton(realId);
    if (hash && changed) history.pushState(null, "", `#${realId}`);
    if (focus) panel.querySelector("h2")?.focus({ preventScroll: true });
    if (scroll) scrollTo(panel);
    return true;
  };

  const hashId = () => {
    const raw = decodeURIComponent(location.hash.slice(1)).trim();
    return raw || null;
  };

  const syncFromLocation = ({ focus = false, scroll = false } = {}) => {
    const id = hashId();
    if (id && activate(id, { hash: false, focus, scroll })) return;
    if (id) history.replaceState(null, "", `${location.pathname}${location.search}`);
    showGrid({ focus, hash: false, scroll });
  };

  for (const button of buttons)
    button.addEventListener("click", () =>
      activate(button.dataset.calcTarget, { hash: true, focus: true, scroll: true }),
    );
  for (const back of backLinks)
    back.addEventListener("click", (event) => {
      event.preventDefault();
      showGrid({ focus: true, hash: true, scroll: true });
    });

  window.addEventListener("hashchange", () => syncFromLocation({ focus: true, scroll: true }));
  window.addEventListener("popstate", () => syncFromLocation({ focus: true, scroll: true }));
  window.addEventListener("calc:show-grid", () =>
    showGrid({ focus: false, hash: true, scroll: false }),
  );

  // Initial state: a valid #id opens that calculator straight away; an empty or unknown link shows the grid.
  // Focus is never moved on load.
  const initial = hashId();
  if (!(initial && activate(initial, { hash: false, focus: false, scroll: true }))) {
    if (initial) history.replaceState(null, "", `${location.pathname}${location.search}`);
    showGrid({ focus: false, hash: false, scroll: false });
  }
}

// Search narrows the grid; groups with no match disappear and the status announces the count.
const search = document.querySelector("[data-calc-search]");
if (search) {
  const status = document.querySelector("[data-calc-status]");
  const groups = [...document.querySelectorAll("[data-calc-group]")];
  const empty = document.querySelector("[data-calc-empty]");
  const filter = () => {
    const q = search.value.trim().toLocaleLowerCase();
    let count = 0;
    for (const group of groups) {
      let visible = 0;
      for (const button of group.querySelectorAll("[data-calc-target]")) {
        const hit = !q || (button.dataset.calcSearchText || "").includes(q);
        button.parentElement.hidden = !hit;
        if (hit) visible += 1;
      }
      group.hidden = visible === 0;
      count += visible;
    }
    if (empty) empty.hidden = !(q && count === 0);
    if (status) {
      status.textContent = q
        ? count
          ? `${count} ${status.dataset.resultsLabel || status.dataset.results || ""}`
          : search.dataset.empty || ""
        : "";
    }
  };
  // Typing in the search while a calculator is open returns to the grid with the results, without taking focus
  // away from the field.
  search.addEventListener("input", () => {
    if (document.body.classList.contains("calc-view-calculator"))
      window.dispatchEvent(new CustomEvent("calc:show-grid"));
    filter();
  });
  filter();
}

// The head's calculator: two sliders over the same formula as the compound-interest card.
const play = document.querySelector("[data-calc-play]");
if (play) {
  const values = JSON.parse(play.dataset.calcPlay);
  const sum = play.querySelector("[data-calc-sum]");
  const draw = () => {
    for (const input of play.querySelectorAll("[data-calc-slide]")) {
      const key = input.dataset.calcSlide;
      values[key] = Number(input.value);
      const text = key === "monthly" ? money.format(values[key]) : input.value;
      play.querySelector(`[data-calc-shown="${key}"]`).textContent = text;
      input.setAttribute("aria-valuetext", text);
      input.style.setProperty(
        "--fill",
        `${((input.value - input.min) / (input.max - input.min)) * 100}%`,
      );
    }
    sum.textContent = money.format(compute("compound", values, lang).rows.balance);
  };
  play.addEventListener("input", draw);
  draw();
}
