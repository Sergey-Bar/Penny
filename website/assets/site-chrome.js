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

// Pip and back to top step aside (.float-tucked on <html>) while a link, button or field of the page is under them, as on
// the homepage (poc-home.js floatingCollides), so on a phone they never cover a call to action or the footer's last links.
const FLOATING = ".pip-btn, .back-to-top:not([hidden])";
const UNDER = "main :is(a, button, summary, input, select, [tabindex], figcaption), footer a";
export function floatingCollides() {
  const boxes = [...document.querySelectorAll(FLOATING)].map((el) => el.getBoundingClientRect()).filter((r) => r.width);
  if (!boxes.length) return false;
  const bar = document.querySelector(".nav")?.getBoundingClientRect().bottom ?? 0;
  const top = Math.min(...boxes.map((r) => r.top)) - 4;
  for (const el of document.querySelectorAll(UNDER)) {
    const c = el.getBoundingClientRect();
    if (!c.width || c.bottom < top || c.bottom <= bar) continue;
    if (boxes.some((r) => c.left < r.right + 4 && r.left - 4 < c.right && c.top < r.bottom + 4 && r.top - 4 < c.bottom) && el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) !== false) return true;
  }
  return false;
}
function initFloating() {
  let frame = 0;
  const check = () => { frame = 0; root.classList.toggle("float-tucked", floatingCollides()); };
  const queue = () => { if (!frame) frame = requestAnimationFrame(check); };
  for (const ev of ["scroll", "resize"]) addEventListener(ev, queue, { passive: true });
  const watch = new MutationObserver(queue); // Pip arrives when the page is idle, back to top after the first screen
  watch.observe(document.body, { childList: true });
  const top = document.querySelector(".back-to-top");
  if (top) watch.observe(top, { attributes: true, attributeFilter: ["hidden"] });
  queue();
}

if (typeof document !== "undefined") // importable from a test
  for (const [init, arg] of [[initShotTheme], [initFloating], [initFooter, [...document.querySelectorAll("footer .foot-col")]]]) {
    try { init(arg); } catch (err) { console.error(init.name, err); }
  }
