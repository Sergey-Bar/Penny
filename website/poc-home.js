// Homepage POC motion glue (poc-home.html only). The page is complete without this file.
// The map itself comes from assets/hub-map.js and hub-live.js, unchanged; this only choreographs it.
const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const NS = "http://www.w3.org/2000/svg";

/** True when motion should stay still: reduced motion, or the site's own motion switch. */
export function prefersCalm() {
  return reduced.matches || root.classList.contains("motion-off");
}

/**
 * The hero's authored moment: the board settles, islands land one by one, and one quiet sweep runs down each
 * route into the centre (all CSS). Numbers islands and routes via --n for the stagger. Starts once 30% of the map (or of the screen) shows.
 */
export function initHeroLanding(hub) {
  const svg = hub?.querySelector(".hub-scene svg");
  if (!svg || prefersCalm() || hub.classList.contains("will-land")) return;
  svg.querySelectorAll(".isl").forEach((el, i) => el.style.setProperty("--n", i));
  svg.querySelectorAll(".hub-route").forEach((el, i) => el.style.setProperty("--n", i)); // link + its sweep
  hub.classList.add("will-land");
  const land = () => {
    hub.classList.add("is-landing");
    // After the authored moment the landing sweep stands down, so selection sweeps start cleanly.
    setTimeout(() => hub.classList.add("is-landed"), 1600);
  };
  if (!("IntersectionObserver" in window)) return land();
  const scene = hub.querySelector(".hub-scene");
  // Already in view at load (the usual desktop case): land now rather than a frame later.
  const r = scene.getBoundingClientRect();
  const visible = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
  if (visible / Math.min(r.height, innerHeight) >= 0.3) return land();
  const io = new IntersectionObserver((entries) => {
    const e = entries.at(-1);
    if (e.intersectionRect.height / Math.min(e.boundingClientRect.height, innerHeight) < 0.3) return;
    land();
    io.disconnect();
  }, { threshold: [0, 0.1, 0.2, 0.3, 0.4] });
  io.observe(scene);
}

/**
 * The centre tile names the whole, "הכספת", over the chosen island's detail (hub-map.js writes the island's short name
 * there, which repeated the island's own label). A copy of the label takes the name; the original stays for hub-map.js.
 */
function initVaultLabel(hub) {
  const label = hub.querySelector(".hub-source-label");
  if (!label) return;
  const name = label.cloneNode();
  name.setAttribute("class", "hub-vault-label");
  name.textContent = "הכספת";
  label.after(name);
  hub.classList.add("has-vault-label");
}

/**
 * The hero's month (demo figures that add up, the way the money really moves). The vault's figures start the month
 * before these movements and end on the board's own figures (net worth ₪80,000, budget left ₪5,700, 72% used), which
 * are also what reduced motion, motion off and settle() show.
 * - income raises cash and net worth; the pension line is the employer's deposit, which is income too;
 * - spending lowers cash and net worth, and uses up the budget;
 * - the loan payment moves cash from the banks to the loan: cash and debt both fall by it, net worth does not change.
 */
export const MAP_FLOWS = [
  { kind: "income", id: "banks", value: 12400 }, // salary into the bank accounts
  { kind: "income", id: "business", value: 4600 }, // a client's payment
  { kind: "expense", id: "budgets", value: -3180 }, // the month's spending, against the budget
  { kind: "income", id: "pension", value: 1850 }, // the employer's pension deposit
  { kind: "transfer", id: "banks", to: "loans", value: -2400 }, // the loan payment: banks → loan, debt down by as much
];
export const MAP_END = { worth: 80000, left: 5700, budget: 20357 }; // hub-live.js's first sample and its budget
/** What a movement does to net worth: a transfer between the household's own accounts and debts changes nothing. */
export const worthChange = (f) => (f.kind === "transfer" ? 0 : f.value);
/**
 * The vault before the month's movements, so that they land exactly on MAP_END:
 * worth 80,000 − (12,400 + 4,600 − 3,180 + 1,850 + 0) = 64,330; budget left 5,700 + 3,180 = 8,880 (56% used).
 */
export const mapStart = (flows = MAP_FLOWS) => ({
  worth: MAP_END.worth - flows.reduce((sum, f) => sum + worthChange(f), 0),
  left: MAP_END.left - flows.filter((f) => f.kind === "expense").reduce((sum, f) => sum + f.value, 0),
});
export const usedPct = (left) => (1 - left / MAP_END.budget) * 100;
/**
 * The part of a route (island → centre, in the map's ground plane) that shows between its island and the vault's
 * board, as [start, end] lengths: the island covers about 97×60 units around its own centre, the board 325×190.
 */
export function openStretch(route) {
  const length = route.getTotalLength();
  const a = route.getPointAtLength(0);
  const inside = (p, cx, cy, w, h) => Math.abs(p.x - cx) / w + Math.abs(p.y - cy) / h <= 1;
  let start = 0;
  let end = length;
  for (let i = 0; i <= 80; i++) {
    const at = (length * i) / 80;
    const p = route.getPointAtLength(at);
    if (!start && !inside(p, a.x, a.y, 97, 60)) start = at;
    if (inside(p, 0, 0, 325, 190)) { end = at; break; }
  }
  return end > start ? [start, end] : [0, length];
}
const shekels = (v) => `${v < 0 ? "−" : ""}₪${numbers.format(Math.abs(Math.round(v)))}`;
export const signed = (v) => `${v < 0 ? "−" : "+"}₪${numbers.format(Math.abs(Math.round(v)))}`;

/**
 * The map's story, once (after the landing): one signed amount tag per movement travels its island's hairline, into
 * the vault for income ("+₪12,400", ok colour) and out of it for an expense ("−₪3,180", alert colour). The vault's
 * figures count with each one: net worth as income lands or an expense leaves, budget left and its ring with the
 * spending. hub-live.js's own cycling is held for good on this page (.is-motion-paused).
 */
function initMapFlow(hub) {
  const svg = hub.querySelector(".hub-scene svg");
  const worth = svg?.querySelector(".t-val-a");
  const left = svg?.querySelector(".t-val-b");
  const used = svg?.querySelector(".t-val-c");
  const ring = svg?.querySelector(".ring");
  if (!worth || !left || !used || !ring) return;
  hub.classList.add("is-motion-paused");
  const paintLeft = (v) => {
    left.textContent = shekels(v);
    used.textContent = `${Math.round(usedPct(v))}%`;
    ring.setAttribute("stroke-dasharray", `${usedPct(v).toFixed(2)} 100`);
  };
  const settle = () => {
    worth.textContent = shekels(MAP_END.worth);
    worth.classList.remove("is-up", "is-down");
    paintLeft(MAP_END.left);
  };
  settle();
  const routes = new Map([...svg.querySelectorAll(".hub-route .link")].map((p) => [p.dataset.routeFor, p]));
  const flows = MAP_FLOWS.filter((f) => routes.has(f.id) && (!f.to || routes.has(f.to)));
  if (flows.length !== MAP_FLOWS.length || prefersCalm()) return;
  const lane = document.createElementNS(NS, "g");
  lane.setAttribute("class", "map-flow");
  svg.append(lane); // above the islands: a tag never slips under a tile
  const scene = hub.querySelector(".hub-scene");
  // A tag drawn in CSS pixels: the group is scaled by the map's own scale, so it reads the same at every width.
  const makeTag = (value, kind) => {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", `map-tag ${kind === "transfer" ? "is-move" : value < 0 ? "is-out" : "is-in"}`);
    const pill = document.createElementNS(NS, "rect");
    const text = document.createElementNS(NS, "text");
    text.setAttribute("direction", "ltr"); // the sign stays in front of the shekel sign
    text.setAttribute("text-anchor", "middle");
    text.setAttribute("y", "4.6");
    text.textContent = signed(value);
    g.append(pill, text);
    lane.append(g);
    const w = Math.ceil(text.getComputedTextLength()) + 16;
    Object.entries({ x: -w / 2, y: -12, width: w, height: 24, rx: 12 }).forEach(([k, v]) => pill.setAttribute(k, v));
    g.half = w / 2;
    return g;
  };
  const wrap = hub.querySelector(".hub-scene-wrap");
  createMotionToggle(wrap, {
    key: "financial-map",
    async story({ wait, tween }) {
      lane.replaceChildren();
      const start = mapStart(flows);
      let net = start.worth;
      let budgetLeft = start.left;
      worth.textContent = shekels(net);
      paintLeft(budgetLeft);
      await wait(1300); // the board lands first
      let turn = 0; // the latest movement owns the vault's figure, so two counts never fight over it
      const count = async (value) => {
        const was = net;
        net += value;
        const mine = ++turn;
        worth.classList.toggle("is-up", value > 0);
        worth.classList.toggle("is-down", value < 0);
        await tween(600, (e) => { if (mine === turn) worth.textContent = shekels(was + value * e); });
        if (mine === turn) worth.classList.remove("is-up", "is-down");
      };
      const k = () => 1380 / (scene.offsetWidth || 1380);
      // One leg of a tag's trip along an island's hairline: into the vault (inward) or out to the island.
      const leg = (tag, id, inward, ms, fade) => {
        const route = routes.get(id);
        const [a, b] = openStretch(route);
        const [from, to] = inward ? [a, b] : [b, a];
        const s = k();
        return tween(ms, (e) => {
          const pt = route.getPointAtLength(from + (to - from) * e);
          const edge = 690 - (tag.half + 4) * s; // on a phone a tag near an outer island stays inside the map
          const x = Math.max(-edge, Math.min(edge, pt.x));
          tag.setAttribute("transform", `translate(${x.toFixed(1)} ${pt.y.toFixed(1)}) scale(${s.toFixed(3)})`);
          tag.style.opacity = Math.min(1, fade.in ? e * 12 : 1, fade.out ? (1 - e) * 8 : 1).toFixed(2);
        });
      };
      await Promise.all(flows.map(async ({ kind, id, to, value }, i) => {
        await wait(i * 650);
        const tag = makeTag(value, kind);
        if (kind === "transfer") {
          // Out of the banks and on to the loan, through the vault: net worth stays as it is.
          await leg(tag, id, true, 1000, { in: true });
          await leg(tag, to, false, 1000, { out: true });
        } else if (kind === "income") {
          await leg(tag, id, true, 1500, { in: true, out: true });
          await count(value);
        } else {
          const spend = count(value); // the money leaves the vault as the tag sets off
          const was = budgetLeft;
          budgetLeft += value;
          tween(600, (e) => paintLeft(was + value * e));
          await leg(tag, id, false, 1500, { in: true, out: true });
          await spend;
        }
        tag.remove();
      }));
    },
    settle() {
      lane.replaceChildren();
      settle();
    },
  });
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

/** Counts a whole number (e.g. "1,234" or "₪1,234") up from zero once. Leaves other text, and later writes, alone. */
export function countUp(el, durationMs = 1400) {
  const text = el.textContent.trim();
  const match = text.match(/^(₪?)(\d[\d,]*)$/);
  if (prefersCalm() || !match) return;
  const [, unit, digits] = match;
  const target = Number(digits.replace(/,/g, ""));
  const start = performance.now();
  let shown = text;
  // Hold the final width while fewer digits show, so the line around the number never reflows (a layout shift).
  const width = el.getBoundingClientRect().width;
  if (getComputedStyle(el).display === "inline") el.style.display = "inline-block";
  el.style.minWidth = `${width}px`;
  const release = () => {
    el.style.removeProperty("min-width");
    el.style.removeProperty("display");
  };
  const tick = (now) => {
    if (el.textContent !== shown) return release(); // gh-stats wrote a fresher number meanwhile
    const p = Math.min(1, (now - start) / durationMs);
    shown = el.textContent = unit + numbers.format(Math.round(target * (1 - (1 - p) ** 4)));
    if (p < 1) requestAnimationFrame(tick);
    else release();
  };
  requestAnimationFrame(tick);
}

// The fixed scroll cue fades out while the map is on screen, so it never covers the board or the Penny mark, and while
// the hero's facts (links) pass behind it, as they do on short screens.
function initScrollCue() {
  const cue = document.querySelector(".scroll-cue");
  const board = document.querySelector(".ch-1 .hero-board");
  const stats = document.querySelector(".ch-1 .hero-stats");
  if (!cue || !board || !("IntersectionObserver" in window)) return;
  const r = board.getBoundingClientRect();
  let onBoard = r.top < innerHeight && r.bottom > 0; // no visible frame before the observer reports
  let frame = 0;
  const update = () => {
    frame = 0;
    const c = cue.getBoundingClientRect();
    const s = stats?.getBoundingClientRect();
    const onStats = !!s && s.width > 0 && s.top < c.bottom + 8 && s.bottom > c.top - 8;
    cue.classList.toggle("is-covered", onBoard || onStats);
  };
  const queue = () => { if (!frame) frame = requestAnimationFrame(update); };
  update();
  new IntersectionObserver(([e]) => { onBoard = e.isIntersecting; update(); }).observe(board);
  for (const ev of ["scroll", "resize"]) addEventListener(ev, queue, { passive: true });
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

const PAUSE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M9.5 4.5v15M14.5 4.5v15"/></svg>';
const PLAY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
const RESTART_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/></svg>';

const EASE = "cubic-bezier(.16,1,.3,1)";
/** The page's --ease as a function of progress (0..1), for figures and packets moved frame by frame. */
export const ease = (p) => {
  // cubic-bezier(.16,1,.3,1): solve x(t) = p by Newton steps, then return y(t).
  const bez = (t, a, b) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let t = p;
  for (let i = 0; i < 6; i++) {
    const x = bez(t, 0.16, 0.3) - p;
    const dx = 3 * 0.16 * (1 - t) ** 2 + 6 * (0.3 - 0.16) * t * (1 - t) + 3 * (1 - 0.3) * t * t;
    if (Math.abs(x) < 1e-4 || !dx) break;
    t = Math.min(1, Math.max(0, t - x / dx));
  }
  return bez(t, 1, 1);
};

/**
 * One pass of a demo, on a clock that stops while the demo is held (paused, off screen or in a hidden tab):
 * wait(ms) and tween(ms, paint) count only running time, and every animation in the frame freezes with them.
 * Once the pass is stopped, wait() rejects, which ends the story.
 */
function createRun(frame) {
  const ctrl = new AbortController();
  const { signal } = ctrl;
  const timers = new Set();
  let heldAt = 0;
  let lost = 0; // ms spent held
  let frozen = [];
  const now = () => (heldAt || performance.now()) - lost;
  const wait = (ms) => new Promise((done, fail) => {
    if (signal.aborted) return fail(signal.reason);
    const t = { left: ms, start: 0, id: 0 };
    t.arm = () => { t.start = performance.now(); t.id = setTimeout(() => { timers.delete(t); done(); }, t.left); };
    timers.add(t);
    if (!heldAt) t.arm();
    signal.addEventListener("abort", () => { clearTimeout(t.id); timers.delete(t); fail(signal.reason); }, { once: true });
  });
  // Moves something frame by frame: paint(eased progress). Resolves at the end, or quietly when the pass stops.
  const tween = (ms, paint, curve = ease) => new Promise((done) => {
    const t0 = now();
    const step = () => {
      if (signal.aborted) return done();
      const p = Math.min(1, (now() - t0) / ms);
      paint(curve(p));
      if (p < 1) requestAnimationFrame(step);
      else done();
    };
    step();
  });
  // n events of a kind on a target (e.g. a CSS animation's iterations); rejects when the pass stops.
  const events = (target, type, n = 1, accept = () => true) => new Promise((done, fail) => {
    if (signal.aborted) return fail(signal.reason);
    let seen = 0;
    const on = (e) => { if (accept(e) && ++seen >= n) { target.removeEventListener(type, on); done(); } };
    target.addEventListener(type, on);
    signal.addEventListener("abort", () => { target.removeEventListener(type, on); fail(signal.reason); }, { once: true });
  });
  return {
    signal, wait, tween, events, now,
    stop: () => ctrl.abort(new Error("stopped")),
    hold() {
      if (heldAt) return;
      heldAt = performance.now();
      for (const t of timers) { clearTimeout(t.id); t.left -= heldAt - t.start; }
      frozen = frame.getAnimations({ subtree: true }).filter((a) => a.playState === "running");
      frozen.forEach((a) => a.pause());
    },
    release() {
      if (!heldAt) return;
      lost += performance.now() - heldAt;
      heldAt = 0;
      for (const t of timers) t.arm();
      frozen.forEach((a) => { if (a.playState === "paused") a.play(); });
      frozen = [];
    },
  };
}

/**
 * The one motion control of every demo, at the frame's bottom inline-end corner (CSS).
 *
 * With story(run): the demo plays ONCE, from the first time 30% of the frame shows, then rests on its final picture.
 * While it plays there is a pause/play button (aria-pressed says paused), and always a restart button that plays it
 * again from the start. The pass holds (its clock and animations freeze) while paused, off screen or in a hidden tab;
 * motion turned off ends it on the final picture. settle() paints that final picture; story(run) must begin by
 * setting its own first frame, so a restart replays it cleanly.
 *
 * With onPlay/onPause instead (the continuous logo rows): only pause/play, run while on screen and not paused.
 * Returns { hold(reason), release(reason), stop() } so a demo can hold on hover or end on the visitor's own click.
 */
export function createMotionToggle(frame, { story, settle = () => {}, onPlay, onPause, key = frame.id || frame.closest("[id]")?.id || "" }) {
  const box = Object.assign(document.createElement("div"), { className: "motion-ctrl" });
  box.dataset.motionKey = key;
  const pause = Object.assign(document.createElement("button"), { type: "button", className: "motion-toggle" });
  pause.setAttribute("aria-label", "השהיית ההדגמה"); // the label stays put: "pressed" says the demo is paused
  const holds = new Set(); // why the demo is held: "user", "offscreen", "hidden", "hover"
  const paint = () => {
    const paused = holds.has("user");
    pause.setAttribute("aria-pressed", String(paused));
    pause.innerHTML = paused ? PLAY_ICON : PAUSE_ICON;
  };
  frame.classList.add("has-motion-toggle");
  let apply = () => {}; // set per mode below
  const hold = (why) => { holds.add(why); apply(); };
  const release = (why) => { holds.delete(why); apply(); };
  pause.addEventListener("click", () => { (holds.has("user") ? release : hold)("user"); paint(); });
  paint();
  box.append(pause);
  frame.append(box);
  const watch = () => {
    document.addEventListener("visibilitychange", () => (document.hidden ? hold : release)("hidden"));
    if ("IntersectionObserver" in window) {
      // On screen means some of the frame is in the middle 70% of the window.
      new IntersectionObserver(([e]) => (e.isIntersecting ? release : hold)("offscreen"), { rootMargin: "-15% 0px" }).observe(frame);
    }
  };

  if (!story) {
    // Continuous: runs while nothing holds it and motion is allowed.
    let running = false;
    apply = () => {
      const run = !holds.size && !prefersCalm();
      if (run === running) return;
      running = run;
      if (run) onPlay();
      else onPause();
    };
    if ("IntersectionObserver" in window) holds.add("offscreen");
    watch();
    reduced.addEventListener("change", apply);
    new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ["class"] });
    apply();
    return { hold, release };
  }

  let run = null;
  const restart = Object.assign(document.createElement("button"), { type: "button", className: "motion-restart", innerHTML: RESTART_ICON });
  restart.setAttribute("aria-label", "הפעלה מחדש של ההדגמה");
  box.prepend(restart);
  const setPlaying = (on) => {
    pause.hidden = !on;
    frame.classList.toggle("is-motion-playing", on);
  };
  apply = () => { if (run) (holds.size ? run.hold : run.release)(); };
  const end = () => {
    if (!run) return;
    run.stop();
    run = null;
    // The pass's own animations go; CSS ones belong to the page's states and settle with them.
    for (const a of frame.getAnimations({ subtree: true })) if (!(a instanceof CSSAnimation || a instanceof CSSTransition)) a.cancel();
    settle();
    setPlaying(false);
  };
  const start = () => {
    end();
    if (prefersCalm()) return;
    holds.delete("user");
    paint();
    const current = run = createRun(frame);
    setPlaying(true);
    apply();
    Promise.resolve(story(current)).then(() => { if (run === current) end(); }, () => {});
  };
  restart.addEventListener("click", start);
  setPlaying(false);
  watch();
  const calm = () => { if (prefersCalm()) end(); };
  reduced.addEventListener("change", calm);
  new MutationObserver(calm).observe(root, { attributes: true, attributeFilter: ["class"] });
  inView(frame).then(() => { if (!run && !prefersCalm()) start(); });
  return { hold, release, stop: end };
}

// Product tour autoplay, once: a quiet fill sweeps across the chosen pill in 7s, then the next tab opens, until the four have
// shown and the tour is back on the first. It holds on hover and focus; any click or key from the visitor ends it.
function initTourAutoplay(tour) {
  const list = tour?.querySelector('[role="tablist"]');
  const tabs = list ? [...list.querySelectorAll('[role="tab"]')] : [];
  if (tabs.length < 2 || prefersCalm()) return;
  const track = Object.assign(document.createElement("span"), { className: "tour-progress" });
  track.setAttribute("aria-hidden", "true");
  const bar = document.createElement("i");
  track.append(bar);
  list.append(track);
  const motion = createMotionToggle(tour, {
    key: "demo",
    async story({ wait }) {
      tabs[0].click(); // site.js switches the panel
      for (let i = 1; i <= tabs.length; i++) {
        bar.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 7000, easing: "linear" });
        await wait(7000);
        tabs[i % tabs.length].click();
      }
    },
  });
  // Hover or focus on the tour holds it, but not on its own pause and restart: those must act at once.
  const hover = (e) => (e.target.closest?.(".motion-ctrl") ? motion.release("hover") : motion.hold("hover"));
  for (const [on, off] of [["pointerover", "pointerleave"], ["focusin", "focusout"]]) {
    tour.addEventListener(on, hover);
    tour.addEventListener(off, () => motion.release("hover"));
  }
  const stop = (e) => { if (e.isTrusted) motion.stop(); };
  list.addEventListener("click", stop);
  list.addEventListener("keydown", stop);
}

/** A small packet that travels a drawn path (start to end, eased arrival) and is gone at the end. */
function sendPacket(run, path, ms = 900, cls = "flow-packet") {
  const svg = path.ownerSVGElement;
  const dot = document.createElementNS(NS, "circle");
  dot.setAttribute("class", cls);
  dot.setAttribute("r", "4");
  svg.append(dot);
  const length = path.getTotalLength();
  return run.tween(ms, (e) => {
    const p = path.getPointAtLength(length * e);
    dot.setAttribute("cx", p.x.toFixed(1));
    dot.setAttribute("cy", p.y.toFixed(1));
  }).then(() => dot.remove());
}

/**
 * Side by side (three columns), the input rail is redrawn in pixels: one curve from each source row's centre to the
 * middle of the engine panel, so a packet leaves every row. Stacked, the short vertical rails stay as drawn.
 */
function drawInputRail(story) {
  const rail = story.querySelector(".ingest-rail-input");
  const svg = rail?.querySelector(".ingest-flow-desktop");
  const rows = [...story.querySelectorAll(".ingest-input-row")];
  const engine = story.querySelector(".ingest-engine-panel");
  if (!svg || !rows.length || !engine || getComputedStyle(svg).display === "none") return;
  const box = rail.getBoundingClientRect();
  const w = box.width;
  const mid = (el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2 - box.top; };
  const to = mid(engine);
  // The rail sits between the columns: on this RTL page the sources are at its right (x = w), the engine at its left.
  const curves = rows.map((row) => { const y = mid(row).toFixed(1); return `M${w.toFixed(1)} ${y} C${(w * 0.48).toFixed(1)} ${y} ${(w * 0.5).toFixed(1)} ${to.toFixed(1)} 0 ${to.toFixed(1)}`; });
  svg.setAttribute("viewBox", `0 0 ${w.toFixed(1)} ${box.height.toFixed(1)}`);
  for (const g of svg.querySelectorAll(".ingest-flow-tracks, .ingest-flow-streaks")) {
    g.replaceChildren(...curves.map((d) => {
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", d);
      if (g.matches(".ingest-flow-streaks")) path.setAttribute("pathLength", "100");
      return path;
    }));
  }
}

/**
 * Chapter 2, "how the data reaches you", once: stage 1 takes the focus as its merchants arrive; a packet leaves each
 * source row for stage 2, which takes the focus and ticks its checks as the packets land; when it is ready a packet
 * goes on to stage 3, which takes the focus as the sorted rows and the updated account appear. It rests with all
 * three complete. The markup opts out of showcase.js's own loop (data-flow-once): showcase.js shows the settled picture
 * and paints each stage this file names through "flow-phase" events.
 */
function initIngest(flow) {
  const story = flow?.querySelector(".ingest-story");
  if (!story || !flow.hasAttribute("data-flow-once")) return;
  const rows = [...story.querySelectorAll(".ingest-input-row")];
  const results = [...story.querySelectorAll(".ingest-result-row")];
  const amount = (el) => Number(el.querySelector("bdi")?.textContent.replace(/[^\d]/g, "") ?? 0);
  const spent = results.reduce((sum, row) => sum + amount(row), 0); // stage 1 shows names and marks only
  const balance = 24680 - spent; // the opening balance of the sample account (vault and showcase.js)
  const detail = story.querySelector("[data-flow-detail]");
  // showcase.js counts its own four sample rows: the page shows every row, so its figures follow the rows here.
  const fix = () => {
    for (const el of story.querySelectorAll("[data-flow-balance]")) el.textContent = `₪${numbers.format(balance)}`;
    for (const el of story.querySelectorAll("[data-flow-change]")) el.textContent = `−₪${numbers.format(spent)}`;
    const code = detail?.querySelector("code");
    const result = detail?.querySelector("b");
    if (code) code.textContent = code.textContent.replace(/^4 /, `${rows.length} `);
    if (result && /^₪[\d,]+$/.test(result.textContent)) result.textContent = `₪${numbers.format(balance)}`;
  };
  const phase = (name) => { flow.dispatchEvent(new CustomEvent("flow-phase", { detail: name })); fix(); };
  fix();
  let frame = 0;
  const fit = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => drawInputRail(story)); };
  fit();
  if ("ResizeObserver" in window) {
    const ro = new ResizeObserver(fit);
    ro.observe(story);
    ro.observe(story.querySelector(".ingest-input-panel") ?? story);
  }
  else addEventListener("resize", fit);
  if (prefersCalm()) return;
  const caption = story.querySelector("[data-flow-caption]");
  const focus = (stage) => { story.dataset.stage = stage; };
  const enter = (el, delay, from) => el.animate([{ opacity: 0, ...from }, { opacity: 1, translate: "0 0", scale: 1 }], { duration: 600, delay, easing: EASE, fill: "backwards" });
  const visible = (svg) => svg && getComputedStyle(svg).display !== "none";
  createMotionToggle(flow, {
    key: "how",
    async story(run) {
      const { wait } = run;
      flow.classList.add("is-playing");
      caption?.setAttribute("aria-live", "off"); // the stages change fast; the caption speaks again once the demo rests
      drawInputRail(story);
      // 1. Stage 1 in focus: the merchants arrive.
      focus("input");
      phase("waiting");
      rows.forEach((row, i) => enter(row, 150 + i * 110, { translate: "0 8px" }));
      await wait(250 + rows.length * 110 + 700);
      // 2. A packet from each source row to stage 2; its checks tick as they land.
      const railIn = story.querySelector(".ingest-rail-input");
      const desk = railIn.querySelector(".ingest-flow-desktop");
      // Stacked (<1000px) the rows sit one above another inside stage 1, so a rail per row would cross the rows under
      // it: there the packets share the one rail between the stages, one per row, in turn.
      const lanes = visible(desk) ? [...desk.querySelectorAll(".ingest-flow-tracks path")] : [railIn.querySelector(".ingest-flow-mobile-track")];
      phase("loading");
      const ticks = ["recognizing", "rules", "matching", "categories"];
      let landed = 0;
      await Promise.all(rows.map(async (row, i) => {
        await wait(i * 160);
        row.animate([{ backgroundColor: "color-mix(in srgb, var(--brand) 8%, transparent)" }, { backgroundColor: "transparent" }], { duration: 700, easing: EASE });
        await sendPacket(run, lanes[Math.min(i, lanes.length - 1)], 850);
        landed += 1;
        if (landed === 1) focus("engine");
        const step = Math.min(ticks.length, Math.ceil((landed * ticks.length) / rows.length));
        if (story.dataset.flowPhase !== ticks[step - 1]) phase(ticks[step - 1]);
      }));
      await wait(900);
      // 3. Stage 2 is ready: one packet on to stage 3, which takes the focus.
      phase("transactions"); // every check complete
      const railOut = story.querySelector(".ingest-rail-out");
      const outDesk = railOut.querySelector(".ingest-flow-desktop");
      const outPath = visible(outDesk) ? outDesk.querySelector(".ingest-flow-tracks") : railOut.querySelector(".ingest-flow-mobile-track");
      if (outPath) await sendPacket(run, outPath, 700);
      focus("output");
      results.forEach((row, i) => {
        enter(row, 100 + i * 90, { translate: "0 6px" });
        const chip = row.querySelector("span");
        if (chip) enter(chip, 300 + i * 90, { scale: 0.85 });
      });
      await wait(300 + results.length * 90 + 900);
      phase("settled");
      const accounts = story.querySelector('[data-output-view="accounts"]');
      if (accounts) enter(accounts, 0, { translate: "0 8px" });
      await wait(900);
    },
    settle() {
      flow.classList.remove("is-playing");
      delete story.dataset.stage;
      phase("settled");
      caption?.setAttribute("aria-live", "polite");
    },
  });
}

/** Coverage logos drift in two rows while on screen; each row is repeated once, hidden from assistive tech, so the loop is seamless. */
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
  // Every row drifts at the pace of the shortest one (the pension row, one loop in 30s), so the long bank row is not faster.
  const rows = [...root.querySelectorAll(".logo-track ul")];
  const pace = () => {
    const halves = rows.map((ul) => ul.offsetWidth / 2);
    const speed = Math.min(...halves) / 30; // px per second
    if (!speed) return;
    rows.forEach((ul, i) => ul.style.setProperty("--drift-dur", `${(halves[i] / speed).toFixed(2)}s`));
  };
  pace();
  document.fonts?.ready.then(pace);
  let frame = 0;
  addEventListener("resize", () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(pace); }, { passive: true });
  root.classList.add("is-paused");
  createMotionToggle(root, { key: "coverage", onPlay: () => root.classList.remove("is-paused"), onPause: () => root.classList.add("is-paused") });
}

/**
 * The plan demo's months. The first is the page's own static picture. In each: food left = ₪2,000 budget × (1 − food
 * bar); forecast = opening balance − card bill, drawn at 150₪ per unit below y=18 (₪24,680); savings = its three parts.
 */
export const PLAN_MONTHS = [
  { month: "ינואר", bars: [74, 92, 48, 62], nums: [520, 18833, 790, 360, 250, 180], line: [18, 96, 57] },
  { month: "פברואר", bars: [58, 92, 41, 47], nums: [840, 20830, 730, 360, 250, 120], line: [14.9, 124, 43.7] },
  { month: "מרץ", bars: [86, 92, 57, 71], nums: [280, 18140, 840, 410, 250, 180], line: [20.8, 82, 61.6] },
  { month: "אפריל", bars: [66, 92, 52, 55], nums: [680, 19690, 750, 380, 190, 180], line: [16.5, 108, 51.3] },
];
/** The forecast line: flat at y0, the card bill falls at x1 down to y1, flat again to the end. */
export const planLine = ([y0, x1, y1]) => `M2 ${y0} H${x1} C${x1 + 20} ${y0} ${x1 + 24} ${y1} ${x1 + 49} ${y1} H238`;

/**
 * Chapter 3, plan: once 30% of a card's picture shows, its line draws or its bars fill, each card on its own.
 * Then, while on screen, the three cards step through demo months together: figures count, bars ease, the line morphs.
 */
function initPlan(grid) {
  if (!grid || prefersCalm()) return;
  for (const viz of grid.querySelectorAll(".plan-viz")) {
    viz.classList.add("will-draw"); // CSS hides the line and bars only under this class, so without this file they show
    inView(viz).then(() => viz.classList.add("is-drawn"));
  }
  // Each figure counts from its first visible pixel, so nobody sees the final value drop back to zero.
  for (const el of grid.querySelectorAll(".plan-preview-label strong")) inView(el, 0.01).then(() => countUp(el, 1200));

  const figures = [...grid.querySelectorAll(".plan-preview-label strong, .plan-breakdown bdi")];
  const bars = [...grid.querySelectorAll(".plan-bars i")];
  const line = grid.querySelector(".plan-line .line");
  const area = grid.querySelector(".plan-line .area");
  const dot = grid.querySelector(".plan-line .dot");
  const tag = grid.parentElement.querySelector(".plan-demo");
  if (figures.length !== 6 || bars.length !== 4 || !line || !area || !dot || !tag) return;
  const month = Object.assign(document.createElement("span"), { className: "plan-month", textContent: PLAN_MONTHS[0].month });
  tag.prepend(month, " · ");
  const mix = (a, b, p) => a.map((v, i) => v + (b[i] - v) * p);
  const paint = (nums, l) => {
    figures.forEach((el, i) => { el.textContent = "₪" + numbers.format(Math.round(nums[i])); });
    line.setAttribute("d", planLine(l));
    area.setAttribute("d", `${planLine(l)} V84 H2 Z`);
    dot.setAttribute("cy", l[2]);
  };
  const show = (m) => {
    bars.forEach((bar, i) => bar.style.setProperty("--w", `${m.bars[i]}%`)); // CSS eases the width
    month.textContent = m.month;
    month.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: EASE });
  };
  const tweenTo = (run, from, to) => {
    show(to);
    return run.tween(900, (e) => paint(mix(from.nums, to.nums, e), mix(from.line, to.line, e)));
  };
  // Once: February, March and April, then back to January, the page's own picture.
  createMotionToggle(grid.parentElement, {
    key: "plan",
    async story(run) {
      let from = PLAN_MONTHS[0]; // a restart has settled on it first
      for (const i of [1, 2, 3, 0]) {
        await run.wait(3500);
        await tweenTo(run, from, (from = PLAN_MONTHS[i]));
      }
    },
    settle() {
      show(PLAN_MONTHS[0]);
      paint(PLAN_MONTHS[0].nums, PLAN_MONTHS[0].line);
    },
  });
}

const TICK_ICON = '<svg class="msg-tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

/**
 * Chapter 3's chat, played once when it comes on screen (restart plays it again): before each bot message Penny is
 * typing for 800ms, and the visitor's message goes out and gets its sent tick; the full chat then rests.
 * New bubbles push the thread up from the composer, as in a real chat. Paused or still, the full chat shows.
 */
function initChat(chat) {
  const body = chat?.querySelector(".chat-body");
  const typing = body?.querySelector(".chat-typing");
  if (!typing || prefersCalm()) return;
  const bubbles = [...body.querySelectorAll(":scope > :is(.day, .msg)")];
  body.querySelector(".msg.me time")?.insertAdjacentHTML("beforeend", TICK_ICON);
  const items = [...bubbles, typing];
  const shown = () => items.filter((el) => !el.classList.contains("is-out"));
  // Shows and hides bubbles; the ones that stay glide to their new places, the new ones rise in.
  const change = (show = [], hide = []) => {
    const stay = shown().filter((el) => !hide.includes(el));
    const before = stay.map((el) => el.getBoundingClientRect().top);
    hide.forEach((el) => el.classList.add("is-out"));
    show.forEach((el) => el.classList.remove("is-out"));
    stay.forEach((el, i) => {
      const dy = before[i] - el.getBoundingClientRect().top;
      if (Math.abs(dy) > 0.5) el.animate([{ translate: `0 ${dy}px` }, { translate: "0 0" }], { duration: 400, easing: EASE });
    });
    show.forEach((el) => el.animate([{ opacity: 0, translate: "0 8px" }, { opacity: 1, translate: "0 0" }], { duration: 400, easing: EASE }));
  };
  createMotionToggle(chat, { key: "telegram", async story({ wait }) {
    body.style.minHeight = `${body.offsetHeight}px`; // the thread is complete here; it keeps this height while it plays
    body.classList.add("is-playing");
    items.forEach((el) => el.classList.add("is-out"));
    await wait(400);
    for (const el of bubbles) {
      if (el.matches(".day")) change([el]);
      else if (el.matches(".me")) {
        el.classList.add("is-sending");
        change([el]);
        await wait(500);
        el.classList.remove("is-sending"); // the sent tick
      }
      else {
        change([typing]);
        body.classList.add("is-typing");
        await wait(800);
        body.classList.remove("is-typing");
        change([el], [typing]);
      }
      await wait(1100);
    }
    change([typing]); // the chat's last line, as in the page's own picture
    await wait(400);
  }, settle() {
    body.classList.remove("is-playing", "is-typing");
    body.style.minHeight = "";
    items.forEach((el) => el.classList.remove("is-out", "is-sending"));
  } });
}

/** Splits text into sentences, keeping every character; a point inside a number ("86.00") does not end one. */
export const splitSentences = (text) => text.split(/(?<=[.!?]\s+)/);

/**
 * The AI example: the question types in, then the answer fades in sentence by sentence; done within 1.5s.
 * The text ends exactly as in the markup. A click on another example (showcase.js) simply takes over.
 */
function initAsk(demo) {
  const convo = demo?.querySelector(".ai-conversation");
  const q = convo?.querySelector(".ai-q");
  const a = convo?.querySelector(".ai-a");
  if (!q || !a || prefersCalm()) return;
  demo.classList.add("will-ask");
  inView(demo).then(() => {
    demo.classList.remove("will-ask");
    const question = q.textContent;
    const answer = a.textContent;
    if (prefersCalm() || !question) return;
    // No letter-by-letter announcements: the live region is off for the moment, and back on after the final text is written.
    const live = convo.getAttribute("aria-live") ?? "polite";
    let restored = false;
    const restore = () => {
      if (!restored) convo.setAttribute("aria-live", live);
      restored = true;
    };
    convo.setAttribute("aria-live", "off");
    // A click on another example is still announced: capture runs before showcase.js writes the new text.
    demo.addEventListener("click", (e) => { if (e.target.closest("[data-ai-example]")) restore(); }, { capture: true });
    // The untyped rest stays in place, transparent, so the bubble never changes size while typing.
    const typed = document.createElement("span");
    const rest = Object.assign(document.createElement("span"), { className: "ai-untyped", textContent: question });
    q.replaceChildren(typed, rest);
    const lines = splitSentences(answer).map((t) => Object.assign(document.createElement("span"), { textContent: t }));
    a.replaceChildren(...lines);
    const perChar = Math.min(40, 700 / question.length);
    const typeEnd = perChar * question.length;
    const gap = lines.length > 1 ? Math.min(200, (1400 - typeEnd - 100 - 400) / (lines.length - 1)) : 0;
    // The bubbles fade in with their first words, never as empty shells.
    const fade = (el, delay) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay, easing: EASE, fill: "backwards" });
    fade(q, 0);
    fade(a, typeEnd + 100);
    lines.slice(1).forEach((line, i) => fade(line, typeEnd + 100 + (i + 1) * gap));
    const start = performance.now();
    const tick = (now) => {
      if (typed.parentNode !== q) return; // another example was chosen
      const n = Math.min(question.length, Math.round((now - start) / perChar));
      typed.textContent = question.slice(0, n);
      rest.textContent = question.slice(n);
      if (n < question.length) requestAnimationFrame(tick);
      else q.textContent = question;
    };
    requestAnimationFrame(tick);
    setTimeout(() => {
      if (typed.parentNode === q) q.textContent = question;
      if (lines[0].parentNode === a) a.textContent = answer;
      setTimeout(restore, 0);
    }, typeEnd + 100 + (lines.length - 1) * gap + 400);
  });
}

/**
 * Chapter 3, MCP: once, a question leaves your AI tool through the read-only bridge to your data (a hollow packet),
 * and the answer comes back the same way (a brand packet); the bridge ticks as each passes. At rest: no packets.
 */
function initMcp(band) {
  const fig = band?.querySelector(".mcp-diagram");
  const links = fig ? [...fig.querySelectorAll(".mcp-link")] : [];
  const hub = fig?.querySelector(".mcp-hub");
  if (links.length !== 2 || !hub || prefersCalm()) return;
  // Along one link, from its inline start (the tools' side on this RTL page) or back from its end.
  const pass = (run, link, back, ask) => {
    const dot = Object.assign(document.createElement("i"), { className: `mcp-packet${ask ? " is-ask" : ""}` });
    link.append(dot);
    const upright = link.clientHeight > link.clientWidth;
    return run.tween(800, (e) => {
      const p = back ? 1 - e : e;
      if (upright) dot.style.top = `calc(${(p * 100).toFixed(1)}% - ${(p * 8).toFixed(1)}px)`;
      else dot.style.insetInlineStart = `calc(${(p * 100).toFixed(1)}% - ${(p * 8).toFixed(1)}px)`;
    }).then(() => dot.remove());
  };
  const tick = () => hub.animate([{ scale: 1 }, { scale: 1.06 }, { scale: 1 }], { duration: 420, easing: EASE });
  createMotionToggle(band, {
    key: "ai",
    async story(run) {
      await run.wait(400);
      await pass(run, links[0], false, true);
      tick();
      await pass(run, links[1], false, true);
      await run.wait(500);
      await pass(run, links[1], true, false);
      tick();
      await pass(run, links[0], true, false);
      await run.wait(300);
    },
    settle: () => fig.querySelectorAll(".mcp-packet").forEach((el) => el.remove()),
  });
}

/**
 * Chapter 4, what enters the computer and what leaves it. Side by side, every transfer gets its own lane, drawn in
 * pixels from its row to its own port on the computer card's edge: outbound lanes are quiet dashed hairlines, inbound
 * ones brand lines. Once (when 30% shows) the lanes draw, then one packet runs each lane in its direction, service by
 * service: out from the computer, back in to it; the port ticks as a packet lands. The encrypted backup's packet
 * carries a lock. Stacked, each transfer's own line carries its packet. It rests with every lane drawn and no packets.
 */
function initPrivacy(map) {
  const wires = map?.querySelector(".privacy-wires");
  const svg = wires?.querySelector("svg");
  const device = map?.querySelector(".privacy-device");
  const transfers = map ? [...map.querySelectorAll(".privacy-transfer")] : [];
  if (!svg || !device || !transfers.length) return;
  const lanes = [];
  const draw = () => {
    const box = wires.getBoundingClientRect();
    if (!box.width || getComputedStyle(wires).display === "none") return;
    // The lanes end on the computer itself: its screen's outer edge, ports spread down the middle of the screen.
    const dev = (device.querySelector(".desk-display") ?? device).getBoundingClientRect();
    const w = dev.left - box.left; // this RTL page: the computer sits at the wires' inline start, on their right
    const mid = dev.top + dev.height / 2 - box.top;
    const gap = Math.min(18, (dev.height * 0.7) / transfers.length);
    svg.setAttribute("viewBox", `0 0 ${box.width.toFixed(1)} ${box.height.toFixed(1)}`);
    svg.removeAttribute("preserveAspectRatio");
    lanes.length = 0;
    const backup = map.querySelector(".privacy-service:last-child"); // the encrypted backup: its packet carries a lock
    svg.replaceChildren(...transfers.flatMap((row, k) => {
      const r = row.getBoundingClientRect();
      const y = (r.top + r.height / 2 - box.top).toFixed(1);
      const port = (mid + (k - (transfers.length - 1) / 2) * gap).toFixed(1);
      const dir = row.dataset.direction;
      // From the services (x = 0) to the computer's edge (x = w).
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", `M0 ${y} C${(w * 0.55).toFixed(1)} ${y} ${(w * 0.45).toFixed(1)} ${port} ${w.toFixed(1)} ${port}`);
      path.setAttribute("pathLength", "100");
      path.setAttribute("class", `lane lane-${dir}`);
      path.style.setProperty("--k", k);
      const dot = document.createElementNS(NS, "circle");
      dot.setAttribute("class", `lane-port lane-port-${dir}`);
      dot.setAttribute("cx", w.toFixed(1));
      dot.setAttribute("cy", port);
      dot.setAttribute("r", "3");
      lanes.push({ path, dot, dir, lock: dir === "out" && row.closest(".privacy-service") === backup });
      return [path, dot];
    }));
    map.classList.add("has-lanes");
  };
  draw();
  if ("ResizeObserver" in window) new ResizeObserver(() => requestAnimationFrame(draw)).observe(map);
  if (prefersCalm()) return;
  // A packet on a lane, in its direction; the port answers its arrival (or its departure, outbound) with one tick.
  const tick = (dot) => dot.animate([{ r: 3 }, { r: 5.5 }, { r: 3 }], { duration: 500, easing: EASE });
  const lanePacket = async (run, lane) => {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", `lane-packet lane-packet-${lane.dir}${lane.lock ? " has-lock" : ""}`);
    g.innerHTML = lane.lock
      ? '<circle r="9"/><path d="M-3.5 -0.5h7v5h-7zM-2 -0.5v-2a2 2 0 0 1 4 0v2"/>'
      : '<circle r="4"/>';
    svg.append(g);
    const length = lane.path.getTotalLength();
    if (lane.dir === "out") tick(lane.dot);
    await run.tween(1000, (e) => {
      const p = lane.path.getPointAtLength(length * (lane.dir === "in" ? e : 1 - e));
      g.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
    });
    g.remove();
    if (lane.dir === "in") tick(lane.dot);
  };
  // Stacked: a dot along the transfer's own line.
  const rowPacket = (run, row) => {
    const track = row.querySelector(".privacy-track");
    if (!track) return run.wait(0);
    const dot = Object.assign(document.createElement("i"), { className: "row-packet" });
    track.append(dot);
    const out = row.dataset.direction === "out";
    return run.tween(1000, (e) => { dot.style.insetInlineStart = `calc(${((out ? e : 1 - e) * 100).toFixed(1)}% - ${((out ? e : 1 - e) * 6).toFixed(1)}px)`; }).then(() => dot.remove());
  };
  createMotionToggle(map, {
    key: "privacy",
    async story(run) {
      map.classList.remove("is-drawn");
      map.classList.add("will-draw");
      await run.wait(60);
      map.classList.add("is-drawn"); // CSS draws the lanes (1000ms, staggered)
      await run.wait(1300);
      const wide = map.classList.contains("has-lanes") && getComputedStyle(wires).display !== "none";
      const services = [...map.querySelectorAll(".privacy-service")];
      await Promise.all(services.map(async (service, i) => {
        await run.wait(i * 700);
        for (const row of service.querySelectorAll(".privacy-transfer")) {
          const lane = lanes[transfers.indexOf(row)];
          await (wide && lane ? lanePacket(run, lane) : rowPacket(run, row));
          await run.wait(150);
        }
      }));
    },
    settle() {
      map.querySelectorAll(".lane-packet, .row-packet").forEach((el) => el.remove());
      map.classList.remove("will-draw");
      map.classList.add("is-drawn");
    },
  });
}

/** Architecture: each step's accents light as 30% of its diagram shows. The words are readable before and after. */
function initArchitecture(section) {
  const wrap = section?.querySelector(".wrap");
  if (!wrap || prefersCalm()) return;
  section.classList.add("will-light");
  for (const title of wrap.querySelectorAll(":scope > .tech-h")) {
    const step = [title];
    for (let el = title.nextElementSibling; el && !el.matches(".tech-h, .cta"); el = el.nextElementSibling) step.push(el);
    inView(step[1] ?? title).then(() => step.forEach((el) => el.classList.add("is-lit")));
  }
}

/** The collapsed deep dive (details.hood) opens when the address or a link points into it, so #architecture still works. */
function initHood(hood) {
  if (!hood) return;
  const inside = (hash) => {
    let id = hash.slice(1);
    try { id = decodeURIComponent(id); } catch {} // a malformed escape (#%E0%A4%A) is just an id nobody has
    const el = id && document.getElementById(id);
    return el && hood.contains(el) ? el : null;
  };
  const reveal = () => {
    const el = inside(location.hash);
    if (!el || hood.open) return;
    hood.open = true;
    el.scrollIntoView();
  };
  // A click on a link to the hash already in the address fires no hashchange: open it before the browser scrolls.
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    if (a && inside(a.getAttribute("href"))) hood.open = true;
  });
  addEventListener("hashchange", reveal);
  reveal();
}

/**
 * Contributors show as photos only: each photo carries the person's name (alt, and a title for the hover tooltip;
 * CSS shows it on keyboard focus). The visible name is dropped from the accessible name so it is not read twice,
 * and the link loses its own title so the name is not announced twice. Re-run when gh-stats.js swaps in the live list.
 */
// Photos shown before the "+N" tile: four full rows of 15 at 1440, four rows of 6 on a phone (the tile takes the last place).
const phone = matchMedia("(max-width: 560px)");
export const peopleCap = () => (phone.matches ? 23 : 59);
// Up to 8 people sit in one row of larger photos; more fill a dense grid; past the cap the grid ends in a "+N" tile.
const FEW = 8;

function initPeople(list) {
  if (!list) return;
  const all = list.parentElement.querySelector(".cta a")?.href ?? "https://github.com/Sergey-Bar/Penny/graphs/contributors";
  const label = () => {
    observer.disconnect();
    list.querySelector(".people-more")?.remove();
    const people = [...list.children];
    const cap = people.length - peopleCap() >= 2 ? peopleCap() : people.length;
    list.dataset.layout = people.length <= FEW ? "few" : cap < people.length ? "more" : "grid";
    people.forEach((li, i) => {
      li.hidden = i >= cap;
      li.style.setProperty("--i", Math.min(i, 24)); // the stagger-in, capped so a long list still lands in time
      const a = li.querySelector("a");
      const name = a?.querySelector("b");
      const img = a?.querySelector("img");
      if (!name || !img) return;
      img.alt = a.dataset.name = name.textContent; // the custom tooltip (CSS) shows data-name on hover and focus
      img.removeAttribute("title");
      a.removeAttribute("title");
      name.setAttribute("aria-hidden", "true");
      // Until the photo arrives the disc shows a quiet placeholder; a photo that fails keeps it.
      if (!img.complete) {
        li.classList.add("is-loading");
        img.addEventListener("load", () => li.classList.remove("is-loading"), { once: true });
      }
    });
    if (people.length - cap >= 2) { // a "+1" tile would hide one face to say so: then everyone shows
      const more = people.length - cap;
      list.insertAdjacentHTML("beforeend", `<li class="people-more"><a href="${all}" aria-label="ועוד ${more} תורמים בגיטהאב" data-name="ועוד ${more}"><bdi dir="ltr">+${more}</bdi></a></li>`);
    }
    observer.observe(list, { childList: true });
  };
  const observer = new MutationObserver(label);
  label();
  phone.addEventListener("change", label);
  if (prefersCalm()) return;
  list.classList.add("will-stagger");
  inView(list).then(() => {
    list.classList.add("is-in");
    // The stagger plays once: when gh-stats.js swaps in the live list later, the new faces just appear.
    setTimeout(() => list.classList.remove("will-stagger", "is-in"), 600 + 24 * 40 + 100);
  });
}

/**
 * The sample vault's scenes (life-preview.js, 18 life stages) change on each turn of its progress line. Once: three
 * changes (about 20s), then the line hides and the card rests on the scene it reached.
 * shortcut: life-preview.js cannot jump back to its first scene, so a restart continues from there; add a reset hook there if needed.
 */
function initVault(vault) {
  const clock = vault?.querySelector(".vault-progress");
  if (!clock || prefersCalm()) return;
  const changes = 3;
  vault.classList.add("is-user-paused");
  createMotionToggle(vault, {
    key: "sample-vault",
    async story({ events }) {
      vault.classList.remove("is-user-paused", "is-played");
      await events(clock, "animationiteration", changes, (e) => e.animationName === "vault-tick");
    },
    settle: () => vault.classList.add("is-user-paused", "is-played"),
  });
}

/** Chapter 5: once 30% of the steps show, a line draws across them and each step's number lights as it arrives. Once. */
function initStart(steps) {
  if (!steps || prefersCalm()) return;
  steps.classList.add("will-draw");
  inView(steps).then(() => steps.classList.add("is-drawn"));
}

/**
 * Chapter 2's automation plates, one at a time, each with its own short demo of the feature: the banks tick as they
 * sync, the rules give each merchant its category, the reminder lands on the date, the two sides of a transfer meet,
 * the files drop into the folder. One pass of the five, then they rest (restart plays them again).
 */
function initPlates(grid) {
  const plates = grid ? [...grid.querySelectorAll(".plate")] : [];
  if (plates.length !== 5 || prefersCalm()) return;
  const show = (el, delay = 0, from = { translate: "0 6px" }) => el && el.animate([{ opacity: 0, ...from }, { opacity: 1, translate: "0 0", scale: 1 }], { duration: 600, delay, easing: EASE, fill: "backwards" });
  const q = (plate, sel) => [...plate.querySelectorAll(sel)];
  const demos = [
    (p) => { q(p, ".mini-check").forEach((el, i) => show(el, 300 + i * 450, { scale: 0.6 })); show(p.querySelector(".mini-ok"), 1750); },
    (p) => { show(p.querySelector(".automation-raw code"), 0, { translate: "0 0" }); q(p, ".mini-cat").forEach((el, i) => show(el, 600 + i * 350, { scale: 0.85 })); show(p.querySelector(".mini-ok"), 1800); },
    (p) => { p.classList.add("is-active"); show(p.querySelector(".mini-cal-copy span"), 500); show(p.querySelector(".mini-bell"), 900, { scale: 0.7 }); },
    (p) => { const [a, b] = q(p, ":scope .plate-viz > div"); show(a, 0, { translate: "0 -6px" }); show(b, 0, { translate: "0 6px" }); show(p.querySelector(".matched-link"), 700, { scale: 0.85 }); },
    (p) => { q(p, ".mini-file").forEach((el, i) => show(el, i * 300, { translate: "0 -10px" })); p.classList.add("is-active"); },
  ];
  createMotionToggle(grid, { key: "automation", async story({ wait }) {
    for (const [i, plate] of plates.entries()) {
      plates.forEach((p) => p.classList.toggle("is-on", p === plate));
      demos[i](plate);
      await wait(3200);
      plate.classList.remove("is-active");
    }
  }, settle: () => plates.forEach((p) => p.classList.remove("is-on", "is-active")) });
}

/**
 * The compare card's moment, once, under 2.5s (so it needs no toggle): a brand hairline traces the card's edge from the
 * heading's corner, then fades into the card's own hairline.
 */
function initCompare(card) {
  if (!card || prefersCalm()) return;
  card.insertAdjacentHTML("beforeend", '<svg class="callout-trace" aria-hidden="true" focusable="false"><rect pathLength="100" x="1" y="1" rx="31" ry="31"/></svg>');
  const rect = card.querySelector(".callout-trace rect");
  inView(card).then(() => {
    if (prefersCalm()) return;
    const trace = rect.animate([{ strokeDashoffset: 100, opacity: 1 }, { strokeDashoffset: 0, opacity: 1, offset: 0.75 }, { strokeDashoffset: 0, opacity: 0 }], { duration: 2200, easing: EASE, fill: "forwards" });
    // Motion turned off mid-trace (the page's switch or the system setting): the card shows its final, plain state.
    const stop = () => { if (prefersCalm()) trace.cancel(); };
    const watch = new MutationObserver(stop);
    watch.observe(root, { attributes: true, attributeFilter: ["class"] });
    reduced.addEventListener("change", stop);
    const done = () => { watch.disconnect(); reduced.removeEventListener("change", stop); card.querySelector(".callout-trace")?.remove(); };
    trace.finished.then(done, done);
  });
}

/** Chapter 3, net worth and portfolio: the two screenshots glide in very slowly (4%) and back, with a rest at each end. */
function initPan(stories) {
  const imgs = stories ? [...stories.querySelectorAll(".shot img")] : [];
  if (!imgs.length || prefersCalm()) return;
  const glide = (to) => imgs.forEach((img, i) => img.animate([{ scale: to ? 1 : 1.04, translate: to ? "0 0" : `${i ? 1.5 : -1.5}% -1.5%` }, { scale: to ? 1.04 : 1, translate: to ? `${i ? 1.5 : -1.5}% -1.5%` : "0 0" }], { duration: 9000, easing: EASE, fill: "forwards" }));
  createMotionToggle(stories, { key: "one-place", async story({ wait }) {
    glide(true);
    await wait(10000);
    glide(false);
    await wait(9000);
  } });
}

/**
 * The hero's "בואו נתחיל": the CSS opens its two options on hover or focus with a mouse; this adds the tap that opens
 * them on touch (and pins them with a mouse), Escape that folds them back onto the button, and aria-expanded that
 * says whether they show.
 */
function initStartCta(cta) {
  const go = cta?.querySelector(".start-go");
  if (!go) return;
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  // The button moves aside by half the options' live width (an option widens to its words), so the group stays centred.
  const options = cta.querySelector(".start-options");
  if (options && "ResizeObserver" in window) new ResizeObserver(() => { if (options.offsetWidth) cta.style.setProperty("--half", `${options.offsetWidth / 2}px`); }).observe(options);
  const sync = () => go.setAttribute("aria-expanded", String(!cta.classList.contains("is-closed")
    && (cta.classList.contains("is-open") || (fine.matches && cta.matches(":hover, :focus-within")))));
  go.addEventListener("click", () => {
    cta.classList.remove("is-closed");
    cta.classList.toggle("is-open");
    sync();
    // On touch the button gives way to the options: the focus goes on to the first of them.
    if (!fine.matches && cta.classList.contains("is-open")) cta.querySelector(".start-opt")?.focus();
  });
  cta.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    cta.classList.remove("is-open");
    cta.classList.add("is-closed");
    go.focus();
    sync();
  });
  // Folded by Escape until the pointer and the focus have both left; then hover and focus open it again.
  const reset = () => {
    if (!cta.matches(":hover, :focus-within")) cta.classList.remove("is-closed");
    sync();
  };
  cta.addEventListener("pointerleave", () => requestAnimationFrame(reset));
  cta.addEventListener("focusout", () => requestAnimationFrame(reset));
  cta.addEventListener("pointerenter", sync);
  cta.addEventListener("focusin", sync);
}

/**
 * site.js puts this machine's rows first and names its system on the sheet (data-os): one row is marked. For a Mac the
 * chip decides, as in os-lead.js: Chromium can tell an Intel Mac (x86) apart; anything else keeps Apple silicon,
 * the same file the hero leads with.
 */
async function initDownload(dialog) {
  const os = dialog?.dataset.os;
  const rows = os ? [...dialog.querySelectorAll(`.download-option[data-os="${os}"]`)] : [];
  let row = rows[0];
  if (!row) return;
  // Watching starts before the async architecture lookup below, so a sheet opened meanwhile is not missed.
  let onOpen = null;
  const sized = new MutationObserver(() => { if (dialog.open) onOpen?.(); });
  sized.observe(dialog, { attributes: true, attributeFilter: ["open"] });
  if (os === "mac") {
    const arch = await navigator.userAgentData?.getHighEntropyValues?.(["architecture"]).then((v) => v.architecture, () => null);
    const intel = arch === "x86" && rows.find((r) => r.href.endsWith("-x64.dmg"));
    if (intel) row.before((row = intel));
  }
  // The file for this machine becomes the large card: what it is, its version, arch and (once GitHub answers) size.
  row.classList.add("is-recommended");
  const name = row.querySelector("b").firstChild.textContent.trim();
  const version = dialog.querySelector(".download-ver")?.textContent.trim();
  const copy = row.querySelector(".download-copy");
  const meta = Object.assign(document.createElement("span"), { className: "download-meta", dir: "ltr", textContent: [version, row.dataset.arch].filter(Boolean).join(" · ") });
  copy.prepend(Object.assign(document.createElement("span"), { className: "download-rec", textContent: "מתאים למחשב שלכם" }));
  copy.append(meta);
  row.append(Object.assign(document.createElement("span"), { className: "download-cta", textContent: `הורדה ל-${name}` }));
  row.nextElementSibling?.before(Object.assign(document.createElement("p"), { className: "download-others", textContent: "מערכות אחרות" }));
  // The size asks GitHub, so only once the sheet is first opened: a visit that never opens it makes no call.
  onOpen = async () => {
    sized.disconnect();
    onOpen = null;
    const size = await releaseSize(version, row.href.split("/").pop());
    if (size) meta.textContent += ` · ${Math.round(size / 1048576)} MB`;
  };
  if (dialog.open) onOpen();
}

/** The size of one file of a release, from GitHub, cached for the visit. null when GitHub cannot say: no size beats a wrong one. */
async function releaseSize(tag, file) {
  if (!tag || !file) return null;
  const key = `penny-release-${tag}`;
  try {
    let assets = JSON.parse(sessionStorage.getItem(key) || "null");
    if (!assets) {
      const r = await fetch(`https://api.github.com/repos/Sergey-Bar/Penny/releases/tags/${encodeURIComponent(tag)}`, { headers: { Accept: "application/vnd.github+json" } });
      if (!r.ok) return null;
      assets = Object.fromEntries((await r.json()).assets.map((a) => [a.name, a.size]));
      sessionStorage.setItem(key, JSON.stringify(assets));
    }
    return assets[file] ?? null;
  } catch {
    return null;
  }
}

/**
 * The floating stack (accessibility, Pip, back to top; stacked in CSS) sits in the inline-end margin. Where the margin
 * is too narrow to hold it, a link, button or field of the page can scroll under it: then Pip and back to top step aside
 * (.float-tucked on <html>) until that spot has scrolled past, so they never cover a call to action or a pause control.
 * The accessibility button never hides. Under 1344px, where the side margin cannot hold it and it would rest on a call
 * to action, it is docked in the bar beside the language and appearance icons instead.
 */
const FLOATING = ".pip-btn, .back-to-top:not([hidden])";
// Page controls, and the device pictures (a floating button on the phone's frame read as part of it).
const UNDER = "main :is(a, button, summary, input, select, [tabindex], .phone, .test-tiers li, figcaption), footer a";
export function floatingCollides() {
  const boxes = [...document.querySelectorAll(FLOATING)].map((el) => el.getBoundingClientRect()).filter((r) => r.width);
  if (!boxes.length) return false;
  const bar = document.querySelector(".nav")?.getBoundingClientRect().bottom ?? 0; // what scrolled under the bar is hidden
  const top = Math.min(...boxes.map((r) => r.top)) - 4;
  for (const el of document.querySelectorAll(UNDER)) {
    const c = el.getBoundingClientRect();
    if (!c.width || c.bottom < top || c.bottom <= bar) continue; // cheap reject: above the stack
    if (boxes.some((r) => c.left < r.right + 4 && r.left - 4 < c.right && c.top < r.bottom + 4 && r.top - 4 < c.bottom) && el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) !== false) return true;
  }
  return false;
}
function initFloating() {
  const a11y = document.querySelector(".a11y-trigger");
  const slot = document.querySelector(".nav-end");
  const narrow = matchMedia("(max-width: 1343px)");
  const dock = () => {
    if (!a11y || !slot) return;
    if (narrow.matches) slot.prepend(a11y);
    else if (a11y.parentElement !== document.body) document.body.append(a11y);
  };
  dock();
  narrow.addEventListener("change", dock);
  let frame = 0;
  const check = () => {
    frame = 0;
    root.classList.toggle("float-tucked", floatingCollides());
  };
  const queue = () => { if (!frame) frame = requestAnimationFrame(check); };
  for (const ev of ["scroll", "resize"]) addEventListener(ev, queue, { passive: true });
  // Pip arrives (in <body>) when the page is idle, and back to top appears after the first screen: both join the check.
  const watch = new MutationObserver(queue);
  watch.observe(document.body, { childList: true });
  const top = document.querySelector(".back-to-top");
  if (top) watch.observe(top, { attributes: true, attributeFilter: ["hidden"] });
  queue();
}

/** The dark twin of a product screenshot (assets/shots/he/dark/<name>.webp), or null for any other image. */
export const darkShot = (url) => {
  const m = /(?:^|\/)(?:assets\/shots\/he|demo\/he)\/([\w-]+\.webp)$/.exec(url ?? "");
  return m ? `assets/shots/he/dark/${m[1]}` : null;
};

/**
 * Product screenshots follow the page's theme (html[data-theme], which theme.js keeps on the resolved light or dark,
 * System included): img src, picture source srcset and the link the preview opens. Without this file they stay light.
 * Same names and sizes, so nothing moves. An open preview switches with them.
 */
function initShotTheme() {
  const items = [...document.querySelectorAll("img[src], source[srcset], a.shot[href]")].flatMap((el) => {
    const attr = el.matches("source") ? "srcset" : el.matches("a") ? "href" : "src";
    const light = el.getAttribute(attr);
    const dark = darkShot(light);
    return dark ? [{ el, attr, light, dark }] : [];
  });
  const preview = document.querySelector("#shot-dialog img");
  const abs = (url) => new URL(url, document.baseURI).href;
  const apply = () => {
    const dark = root.dataset.theme === "dark";
    for (const it of items) {
      const from = it.el.getAttribute(it.attr);
      const to = dark ? it.dark : it.light;
      if (from === to) continue;
      if (preview?.getAttribute("src") && preview.src === abs(from)) preview.src = abs(to);
      it.el.setAttribute(it.attr, to);
    }
  };
  apply();
  new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
}

/** Footer columns are open accordions in the markup (and without this file); on a phone they fold to their headings. */
function initFooter(cols) {
  const narrow = matchMedia("(max-width: 640px)");
  // Wide, every column is open and its summary is only a heading: out of the tab order, and a click or key cannot fold it.
  const hold = (e) => { if (!narrow.matches) e.preventDefault(); };
  const sync = () => cols.forEach((d) => {
    d.open = !narrow.matches;
    const summary = d.querySelector(":scope > summary");
    // Wide, the summary is the column's heading; on a phone it is the accordion button.
    if (narrow.matches) { summary?.removeAttribute("tabindex"); summary?.removeAttribute("role"); }
    else { summary?.setAttribute("tabindex", "-1"); summary?.setAttribute("role", "heading"); }
  });
  for (const d of cols) {
    const summary = d.querySelector(":scope > summary");
    summary?.addEventListener("click", hold);
    summary?.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") hold(e); });
  }
  sync();
  narrow.addEventListener("change", sync);
}

// Each part starts on its own: one that throws (or rejects) is logged and the rest of the page still comes alive.
const run = (init, ...args) => {
  try {
    Promise.resolve(init(...args)).catch((err) => console.error(init.name, err));
  } catch (err) {
    console.error(init.name, err);
  }
};
run(initShotTheme);
const hub = document.querySelector(".ch-1 [data-hub]");
// hub-map.js runs before this file (module order): no map by now means it failed or never loaded, so the plain cards
// it reserved room for come back instead of an empty block.
if (hub && !hub.classList.contains("ready")) hub.closest(".hero-board")?.classList.add("map-failed");
if (hub?.classList.contains("ready")) {
  run(initVaultLabel, hub);
  run(initHeroLanding, hub);
  run(initTilt, hub);
  run(initMapFlow, hub);
}
run(initVault, document.querySelector(".ch-1 .sample-vault.has-scene-timer"));
run(initScrollCue);
for (const el of document.querySelectorAll(".hero-stats [data-gh]")) run(countUp, el);
run(initTourAutoplay, document.querySelector(".ch-2 .product-tour"));
run(initIngest, document.querySelector(".ch-2 [data-import-flow]"));
run(initLogoWall, document.querySelector(".ch-2 .coverage-grid"));
run(initPlan, document.querySelector(".ch-3 .plan-grid"));
run(initChat, document.querySelector(".ch-3 #telegram .chat"));
run(initAsk, document.querySelector(".ch-3 #ai .ai-demo"));
run(initMcp, document.querySelector(".ch-3 #ai .ai-mcp"));
run(initPrivacy, document.querySelector(".ch-4 #privacy .boundary-map"));
run(initArchitecture, document.querySelector(".ch-4 #architecture"));
run(initHood, document.querySelector(".ch-4 .hood"));
run(initPeople, document.querySelector(".ch-4 [data-contributors]"));
run(initStart, document.querySelector(".ch-5 .steps"));
run(initPlates, document.querySelector(".ch-2 .plates"));
run(initPan, document.querySelector(".ch-3 #one-place .stories"));
run(initCompare, document.querySelector(".ch-4 .compare-callout"));
run(initDownload, document.getElementById("download-dialog"));
run(initStartCta, document.querySelector(".ch-1 .start-cta"));
run(initFloating);
run(initFooter, [...document.querySelectorAll("footer .foot-col")]);
