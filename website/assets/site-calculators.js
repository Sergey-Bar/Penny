// Website calculator workspace: one catalogue, one active calculator, live previews for the
// formulas shared with the app. The formulas live in calc-core.js so the build and the browser agree.
import { compute } from "./calc-core.js";

const lang = document.documentElement.lang === "en" ? "en" : document.documentElement.lang === "ru" ? "ru" : "he";
const money = new Intl.NumberFormat(lang === "he" ? "he-IL" : lang === "ru" ? "ru-RU" : "en-US", {
  style: "currency",
  currency: "ILS",
  maximumFractionDigits: 0,
});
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

const panelFor = (id) => document.querySelector(`[data-calc-panel="${id}"]`);
const buttons = [...document.querySelectorAll("[data-calc-target]")];
const indexFold = document.querySelector(".calc-index-fold");
const narrow = window.matchMedia("(max-width: 1019px)");
let active = "compound";

const activate = (id, { scroll = false, hash = true } = {}) => {
  const panel = panelFor(id);
  if (!panel) return;
  const changed = id !== active;
  active = id;
  for (const button of buttons)
    button.setAttribute("aria-current", String(button.dataset.calcTarget === id));
  for (const other of document.querySelectorAll("[data-calc-panel]"))
    other.hidden = other !== panel;
  if (hash && changed) history.pushState(null, "", `#${id}`);
  if (scroll) {
    if (narrow.matches && indexFold) indexFold.open = false;
    const top = panel.getBoundingClientRect().top + window.scrollY - 78;
    window.scrollTo({ top, behavior: "smooth" });
  }
};

const read = (panel) =>
  Object.fromEntries(
    [...panel.querySelectorAll("[data-calc-field]")].map((input) => [
      input.dataset.calcField,
      Math.max(0, Number(input.value) || 0),
    ]),
  );

const render = (panel) => {
  if (panel.dataset.live !== "true") return;
  const id = panel.dataset.calcPanel;
  const result = compute(id, read(panel), lang === "he");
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
  for (const panel of stage.querySelectorAll("[data-calc-panel]")) {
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
  for (const button of buttons)
    button.addEventListener("click", () =>
      activate(button.dataset.calcTarget, { scroll: true, hash: true }),
    );
  const fromHash = () => {
    const id = location.hash.slice(1);
    if (!id) {
      activate("compound", { hash: false });
      return;
    }
    if (panelFor(id)) activate(id, { hash: false });
  };
  window.addEventListener("hashchange", fromHash);
  window.addEventListener("popstate", fromHash);
  if (location.hash) fromHash();
  if (narrow.matches && indexFold) indexFold.open = false;
}

// Search narrows the catalogue; groups with no match disappear and the status announces the count.
const search = document.querySelector("[data-calc-search]");
if (search) {
  const status = document.querySelector("[data-calc-status]");
  const groups = [...document.querySelectorAll("[data-calc-group]")];
  const filter = () => {
    const q = search.value.trim().toLocaleLowerCase();
    if (narrow.matches && indexFold && q) indexFold.open = true;
    let count = 0;
    for (const group of groups) {
      let visible = 0;
      for (const button of group.querySelectorAll("[data-calc-target]")) {
        const hit = !q || button.dataset.calcSearchText.includes(q);
        button.parentElement.hidden = !hit;
        if (hit) visible += 1;
      }
      group.hidden = visible === 0;
      count += visible;
    }
    if (q && count) {
      const current = document.querySelector(`[data-calc-group] [data-calc-target="${active}"]`);
      if (current && current.parentElement.hidden) {
        const first = document.querySelector(
          "[data-calc-group] li:not([hidden]) [data-calc-target]",
        );
        if (first) activate(first.dataset.calcTarget, { hash: false });
      }
    }
    if (status)
      status.textContent = q
        ? count
          ? `${count} ${status.dataset.results || ""}`
          : search.dataset.empty || ""
        : "";
  };
  search.addEventListener("input", filter);
  filter();
}
