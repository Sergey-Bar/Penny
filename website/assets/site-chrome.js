// Shared glue for every subpage, from the homepage's poc-home.js: screenshots follow the theme, and the footer folds on a
// phone. The pages are complete without this file (light screenshots, open footer columns).
const root = globalThis.document?.documentElement;

// The screenshots that have a dark twin, in assets/shots/<lang>/dark/ (the same names in both languages).
const DARK = new Set(
  "a11y ahead budget calculators fi home investments learn life m-budget m-future m-home m-more m-transactions mortgage recap summary transactions wellbeing".split(" "),
);
/** The dark twin of a light screenshot (assets/shots/<lang>/x.webp or demo/<lang>/x.webp), or null when it has none. */
export const darkShot = (url) => {
  const m = /^(.*?)(?:assets\/shots|demo)\/(he|en)\/([\w-]+)\.webp$/.exec(url ?? "");
  return m && DARK.has(m[3]) ? `${m[1]}assets/shots/${m[2]}/dark/${m[3]}.webp` : null;
};

/** img src, picture source srcset and a.shot href swap to the dark twin while the page is dark (theme.js sets data-theme). */
function initShotTheme() {
  const items = [...document.querySelectorAll("img[src], source[srcset], a.shot[href]")].flatMap((el) => {
    const attr = el.matches("source") ? "srcset" : el.matches("a") ? "href" : "src";
    const light = el.getAttribute(attr);
    const dark = darkShot(light);
    return dark ? [{ el, attr, light, dark }] : [];
  });
  if (!items.length) return;
  const apply = () => {
    const dark = root.dataset.theme === "dark";
    for (const it of items) it.el.setAttribute(it.attr, dark ? it.dark : it.light);
  };
  apply();
  new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
}

/** Footer columns are open in the markup; at 640px and below they fold to accordions. Wider, the summary is a heading. */
function initFooter(cols) {
  const narrow = matchMedia("(max-width: 640px)");
  const hold = (e) => { if (!narrow.matches) e.preventDefault(); };
  const sync = () => cols.forEach((d) => {
    d.open = !narrow.matches;
    const summary = d.querySelector(":scope > summary");
    if (narrow.matches) { for (const a of ["tabindex", "role", "aria-level"]) summary?.removeAttribute(a); }
    else { summary?.setAttribute("tabindex", "-1"); summary?.setAttribute("role", "heading"); summary?.setAttribute("aria-level", "2"); } // aria-level is only valid with the heading role
  });
  for (const d of cols) {
    const summary = d.querySelector(":scope > summary");
    summary?.addEventListener("click", hold);
    summary?.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") hold(e); });
  }
  sync();
  narrow.addEventListener("change", sync);
}

if (typeof document !== "undefined") // importable from a test
  for (const [init, arg] of [[initShotTheme], [initFooter, [...document.querySelectorAll("footer .foot-col")]]]) {
    try { init(arg); } catch (err) { console.error(init.name, err); }
  }
