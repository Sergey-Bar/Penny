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

/** Resolves once `ratio` of the element (or of the screen, for elements taller than it) is in view. At once when calm. */
export function inView(el, ratio = 0.3) {
  return new Promise((resolve) => {
    if (prefersCalm() || !("IntersectionObserver" in window)) return resolve();
    const io = new IntersectionObserver((entries) => {
      const e = entries.at(-1);
      if (e.intersectionRect.height / Math.min(e.boundingClientRect.height, innerHeight) < ratio) return;
      io.disconnect();
      resolve();
    }, { threshold: Array.from({ length: 11 }, (_, i) => i / 10) });
    io.observe(el);
  });
}

// Product tour autoplay: the line under the chosen tab fills in 7s, then the next tab opens.
// CSS pauses it on hover, focus and off screen; any click or key from the visitor ends it.
function initTourAutoplay(tour) {
  const list = tour?.querySelector('[role="tablist"]');
  const tabs = list ? [...list.querySelectorAll('[role="tab"]')] : [];
  if (tabs.length < 2 || prefersCalm()) return;
  const bar = Object.assign(document.createElement("span"), { className: "tour-progress" });
  bar.setAttribute("aria-hidden", "true");
  list.append(bar);
  const restart = () => {
    bar.classList.remove("is-ticking");
    void bar.offsetWidth; // restart the CSS animation
    bar.classList.add("is-ticking");
  };
  bar.addEventListener("animationend", () => {
    const i = tabs.findIndex((t) => t.getAttribute("aria-selected") === "true");
    tabs[(i + 1) % tabs.length].click(); // site.js switches the panel
    restart();
  });
  const stop = (e) => e.isTrusted && bar.remove();
  list.addEventListener("click", stop);
  list.addEventListener("keydown", stop);
  tour.classList.add("is-offscreen");
  if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => tour.classList.toggle("is-offscreen", !e.isIntersecting)).observe(tour);
  else tour.classList.remove("is-offscreen");
  restart();
}

// showcase.js's caption for the settled story; this page is Hebrew only.
const INGEST_SETTLED = "התמונה מעודכנת";
const EASE = "cubic-bezier(.16,1,.3,1)";

/**
 * Chapter 2's authored moment: once 30% of the pipeline shows, the rows travel source → engine → output,
 * the four steps tick, and each row lands with its category. One pass, done in 1.45s; then it rests settled.
 * showcase.js would loop the stages every ~16s, so it is paused and left driving a detached copy.
 */
function initIngest(flow) {
  const old = flow?.querySelector(".ingest-story");
  if (!old) return;
  const pause = flow.querySelector(".ingest-sample-note .demo-pause");
  pause?.click();
  pause?.remove();
  const story = old.cloneNode(true);
  old.replaceWith(story);
  const checks = [...story.querySelectorAll("[data-flow-check]")];
  const views = [...story.querySelectorAll("[data-output-view]")];
  const caption = story.querySelector("[data-flow-caption]");
  const detail = story.querySelector("[data-flow-detail]");
  // Back to the detail the markup ships with; showcase.js had already swapped in its waiting text.
  detail?.classList.remove("is-empty");
  if (detail) [detail.querySelector("code").textContent, detail.querySelector("b").textContent] = ["NETFLIX.COM", "נטפליקס"];
  const setChecks = (active) => checks.forEach((c, i) => (c.dataset.state = i < active ? "complete" : i === active ? "active" : "pending"));
  const setOutput = (done) => {
    for (const v of views) v.hidden = (v.dataset.outputView === "waiting") === done;
    story.dataset.flowPhase = done ? "settled" : "waiting";
    if (done) caption.textContent = INGEST_SETTLED;
  };
  const settle = () => {
    flow.classList.remove("will-ingest");
    story.style.setProperty("--flow-progress", 1);
    setChecks(checks.length);
    setOutput(true);
  };
  if (prefersCalm()) return settle();
  story.style.setProperty("--flow-progress", 0);
  setChecks(-1);
  setOutput(false);
  flow.classList.add("will-ingest");
  inView(flow).then(() => {
    if (prefersCalm()) return settle();
    const stacked = getComputedStyle(story).gridTemplateColumns.split(" ").length < 3;
    const toward = getComputedStyle(story).direction === "rtl" ? -1 : 1;
    const [dx, dy] = stacked ? [0, 12] : [12 * toward, 0];
    flow.classList.remove("will-ingest"); // the streaks draw (CSS transitions)
    story.dataset.flowPhase = "loading";
    story.style.setProperty("--flow-progress", 1);
    story.querySelectorAll(".ingest-input-row").forEach((row, i) => row.animate(
      [{ translate: "0 0" }, { translate: `${dx}px ${dy}px`, opacity: 0.5 }, { translate: "0 0", opacity: 1 }],
      { duration: 600, delay: i * 60, easing: EASE },
    ));
    checks.forEach((_, i) => setTimeout(() => setChecks(i), 200 + i * 150));
    setTimeout(() => {
      setChecks(checks.length);
      setOutput(true);
      story.querySelectorAll(".ingest-result-row").forEach((row, i) => {
        row.animate([{ opacity: 0, translate: `${-dx}px ${-dy}px` }, { opacity: 1, translate: "0 0" }], { duration: 450, delay: i * 50, easing: EASE, fill: "backwards" });
        row.querySelector("[data-flow-category]")?.animate([{ opacity: 0, scale: 0.85 }, { opacity: 1, scale: 1 }], { duration: 300, delay: 150 + i * 50, easing: EASE, fill: "backwards" });
      });
      story.querySelector('[data-output-view="accounts"]')?.animate([{ opacity: 0, translate: "0 8px" }, { opacity: 1, translate: "0 0" }], { duration: 450, delay: 150, easing: EASE, fill: "backwards" });
    }, 850);
  });
}

/** Coverage logos drift in two rows; each row is repeated once, hidden from assistive tech, so the loop is seamless. */
export function initLogoWall(root) {
  if (!root || prefersCalm() || root.querySelector(".logo-track")) return;
  for (const list of root.querySelectorAll(".coverage-card > ul")) {
    const track = document.createElement("div");
    track.className = "logo-track";
    list.before(track);
    track.append(list);
    for (const li of [...list.children]) {
      const copy = li.cloneNode(true);
      copy.setAttribute("aria-hidden", "true");
      list.append(copy);
    }
  }
}

const hub = document.querySelector(".ch-1 [data-hub]");
if (hub) {
  initHeroLanding(hub);
  initTilt(hub);
}
initScrollCue();
for (const el of document.querySelectorAll(".hero-stats [data-gh]")) countUp(el);
initTourAutoplay(document.querySelector(".ch-2 .product-tour"));
initIngest(document.querySelector(".ch-2 [data-import-flow]"));
initLogoWall(document.querySelector(".ch-2 .coverage-grid"));
