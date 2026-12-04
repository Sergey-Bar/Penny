// Homepage POC motion glue (poc-home.html only). The page is complete without this file.
// The map itself comes from assets/hub-map.js and hub-live.js, unchanged; this only choreographs it.
const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const NS = "http://www.w3.org/2000/svg";

/** True when motion should stay still: reduced motion, or the site's own motion switch. */
export function prefersCalm() {
  return reduced.matches || root.classList.contains("motion-off");
}

// Two glowing coins ride every link into the board centre, starting `delay` seconds into the svg timeline.
function addCoins(svg, delay) {
  const links = svg.querySelector(".links");
  if (!links || svg.querySelector(".coins")) return;
  const g = document.createElementNS(NS, "g");
  g.setAttribute("class", "coins");
  svg.querySelectorAll("path.link").forEach((path, i) => {
    path.id ||= `route-${i}`;
    const dur = 2.6 + (i % 3) * 0.5;
    for (let k = 0; k < 2; k++) {
      for (const [cls, r, lag] of [["coin-trail", 6, 0.12], ["coin", 3.2, 0]]) {
        const begin = `${(delay + i * 0.35 + (k * dur) / 2 + lag).toFixed(2)}s`;
        const coin = document.createElementNS(NS, "circle");
        coin.setAttribute("class", cls);
        coin.setAttribute("r", r);
        coin.setAttribute("opacity", "0");
        const move = document.createElementNS(NS, "animateMotion");
        // The links run from the island to the centre (hub-map.js), so 0 → 1 is inward.
        for (const [name, value] of Object.entries({ dur: `${dur}s`, begin, repeatCount: "indefinite", keyPoints: "0;1", keyTimes: "0;1", calcMode: "spline", keySplines: "0.45 0 0.55 1" })) move.setAttribute(name, value);
        const mpath = document.createElementNS(NS, "mpath");
        mpath.setAttribute("href", `#${path.id}`);
        move.append(mpath);
        const show = document.createElementNS(NS, "set");
        for (const [name, value] of Object.entries({ attributeName: "opacity", to: "1", begin })) show.setAttribute(name, value);
        coin.append(move, show);
        g.append(coin);
      }
    }
  });
  links.after(g); // over the floor and links, under the islands and the vault
}

/**
 * The hero's authored moment: the board settles, islands land one by one, then coins flow into the centre.
 * Numbers islands and links via --n for the CSS stagger. Starts once 30% of the map (or of the screen) shows.
 */
export function initHeroLanding(hub) {
  const svg = hub?.querySelector(".hub-scene svg");
  if (!svg || prefersCalm() || hub.classList.contains("will-land")) return;
  svg.querySelectorAll(".isl").forEach((el, i) => el.style.setProperty("--n", i));
  svg.querySelectorAll("path.link").forEach((el, i) => el.style.setProperty("--n", i));
  hub.classList.add("will-land");
  const land = () => {
    hub.classList.add("is-landing");
    addCoins(svg, svg.getCurrentTime() + 1.4);
  };
  if (!("IntersectionObserver" in window)) return land();
  const scene = hub.querySelector(".hub-scene");
  // Already in view at load (the usual desktop case): land now rather than a frame later.
  const r = scene.getBoundingClientRect();
  const visible = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
  if (visible / Math.min(r.height, innerHeight) >= 0.3) land();
  new IntersectionObserver((entries) => {
    const e = entries.at(-1);
    if (!hub.classList.contains("is-landing")) {
      const shown = e.intersectionRect.height / Math.min(e.boundingClientRect.height, innerHeight);
      if (shown < 0.3) return;
      land();
    }
    // The coins only move while the map is on screen.
    if (e.isIntersecting) svg.unpauseAnimations();
    else svg.pauseAnimations();
  }, { threshold: [0, 0.1, 0.2, 0.3, 0.4] }).observe(scene);
}

// The board leans towards the pointer, at most 4°, on devices that can hover.
function initTilt(hub) {
  const wrap = hub.querySelector(".hub-scene-wrap");
  const area = hub.closest(".hero") ?? hub;
  if (!wrap || prefersCalm() || !matchMedia("(hover: hover)").matches) return;
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  let frame = 0;
  area.addEventListener("pointermove", (e) => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (prefersCalm()) return;
      const r = wrap.getBoundingClientRect();
      const x = clamp(((e.clientX - r.left) / r.width) * 2 - 1);
      const y = clamp(((e.clientY - r.top) / r.height) * 2 - 1);
      wrap.style.setProperty("--ry", `${(x * 4).toFixed(2)}deg`);
      wrap.style.setProperty("--rx", `${(-y * 4).toFixed(2)}deg`);
    });
  });
  area.addEventListener("pointerleave", () => {
    cancelAnimationFrame(frame);
    wrap.style.removeProperty("--rx");
    wrap.style.removeProperty("--ry");
  });
}

const numbers = new Intl.NumberFormat(root.lang || "he");

/** Counts a plain whole number (e.g. "1,234") up from zero once. Leaves other text, and later writes, alone. */
export function countUp(el, durationMs = 1400) {
  const text = el.textContent.trim();
  if (prefersCalm() || !/^\d[\d,]*$/.test(text)) return;
  const target = Number(text.replace(/,/g, ""));
  const start = performance.now();
  let shown = text;
  const tick = (now) => {
    if (el.textContent !== shown) return; // gh-stats wrote a fresher number meanwhile
    const p = Math.min(1, (now - start) / durationMs);
    shown = el.textContent = numbers.format(Math.round(target * (1 - (1 - p) ** 4)));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// The fixed scroll cue fades out while the map is on screen, so it never covers the board or the Penny mark.
function initScrollCue() {
  const cue = document.querySelector(".scroll-cue");
  const board = document.querySelector(".ch-1 .hero-board");
  if (!cue || !board || !("IntersectionObserver" in window)) return;
  const r = board.getBoundingClientRect();
  cue.classList.toggle("is-covered", r.top < innerHeight && r.bottom > 0); // no visible frame before the observer reports
  new IntersectionObserver(([e]) => cue.classList.toggle("is-covered", e.isIntersecting)).observe(board);
}

const hub = document.querySelector(".ch-1 [data-hub]");
if (hub) {
  initHeroLanding(hub);
  initTilt(hub);
}
initScrollCue();
for (const el of document.querySelectorAll(".hero-stats [data-gh]")) countUp(el);
