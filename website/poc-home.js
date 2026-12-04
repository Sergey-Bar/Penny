// Homepage POC motion glue (poc-home.html only). The page is complete without this file.
// The map itself comes from assets/hub-map.js and hub-live.js, unchanged; this only choreographs it.
const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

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

/**
 * The one pause/play control of every looping demo: a 32px button at the frame's bottom inline-end corner (CSS).
 * The demo runs only while the frame is on screen, the tab is visible, motion is allowed and the visitor has not
 * paused it; onPlay and onPause fire on each change of that. The visitor's choice lasts for the session.
 */
// key names the demo in sessionStorage (its pause survives a reload): the frame's own id, or the explicit key its caller gives.
export function createMotionToggle(frame, { onPlay, onPause, key: name = frame.id || frame.closest("[id]")?.id || "" }) {
  const key = `penny.poc.paused.${name}`;
  let paused = false;
  try { paused = sessionStorage.getItem(key) === "1"; } catch {}
  let onScreen = !("IntersectionObserver" in window);
  let running = false;
  const sync = () => {
    const run = !paused && onScreen && !document.hidden && !prefersCalm();
    if (run === running) return;
    running = run;
    (run ? onPlay : onPause)();
  };
  const button = Object.assign(document.createElement("button"), { type: "button", className: "motion-toggle" });
  const paint = () => {
    button.setAttribute("aria-pressed", String(paused)); // the label stays put: "pressed" says the demo is paused
    button.innerHTML = paused ? PLAY_ICON : PAUSE_ICON;
  };
  button.setAttribute("aria-label", "השהיית ההדגמה");
  button.addEventListener("click", () => {
    paused = !paused;
    try { sessionStorage.setItem(key, paused ? "1" : "0"); } catch {}
    paint();
    sync();
  });
  paint();
  frame.classList.add("has-motion-toggle");
  frame.append(button);
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["class"] });
  // On screen means some of the frame is in the middle 70% of the window.
  if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); }, { rootMargin: "-15% 0px" }).observe(frame);
  else sync();
  return button;
}

const EASE = "cubic-bezier(.16,1,.3,1)";

/**
 * A scripted demo that loops while its toggle runs. story(wait) plays one pass; wait(ms) rejects once the demo stops,
 * which ends the pass. On stop, the script's own animations are dropped and settle() shows the complete picture.
 */
function loopDemo(frame, key, story, settle) {
  let stop = null;
  return createMotionToggle(frame, {
    key,
    onPlay() {
      const ctrl = new AbortController();
      stop = () => ctrl.abort();
      const wait = (ms) => new Promise((done, fail) => {
        if (ctrl.signal.aborted) return fail(ctrl.signal.reason);
        const t = setTimeout(done, ms);
        ctrl.signal.addEventListener("abort", () => { clearTimeout(t); fail(ctrl.signal.reason); }, { once: true });
      });
      (async () => { for (;;) await story(wait); })().catch(() => {});
    },
    onPause() {
      stop?.();
      for (const a of frame.getAnimations({ subtree: true })) if (!(a instanceof CSSAnimation || a instanceof CSSTransition)) a.cancel();
      settle();
    },
  });
}

// Product tour autoplay: the line under the chosen tab fills in 7s, then the next tab opens.
// CSS pauses it on hover and focus, the toggle off screen or on request; any click or key from the visitor ends it.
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
  tour.classList.add("is-paused");
  const toggle = createMotionToggle(tour, { key: "demo", onPlay: () => tour.classList.remove("is-paused"), onPause: () => tour.classList.add("is-paused") });
  const stop = (e) => {
    if (!e.isTrusted) return;
    bar.remove();
    toggle.remove(); // nothing moves any more
  };
  list.addEventListener("click", stop);
  list.addEventListener("keydown", stop);
  restart();
}

// The input paths are drawn for rows from y=130 to y=328 of a 430-unit box: stretch the rail so they land on the real row centres.
function fitInputRail(story) {
  const rail = story.querySelector(".ingest-rail-input");
  const rows = story.querySelectorAll(".ingest-input-row");
  if (!rail || rows.length < 2) return;
  if (getComputedStyle(story).gridTemplateColumns.split(" ").length < 3) return void rail.removeAttribute("style");
  const top = story.getBoundingClientRect().top;
  const mid = (el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2 - top; };
  const unit = (mid(rows[rows.length - 1]) - mid(rows[0])) / 198;
  rail.style.marginTop = `${mid(rows[0]) - 130 * unit}px`;
  rail.style.height = `${430 * unit}px`;
}

/**
 * Chapter 2's living demo, in a loop while it is on screen: the rows arrive (focus on the source), the engine takes
 * the focus and ticks its four steps, then the output takes it as the rows land with their categories and the
 * account updates; a rest, and again. The markup opts out of showcase.js's own loop (data-flow-once): showcase.js
 * shows the settled picture and paints each stage this file names through "flow-phase" events.
 */
function initIngest(flow) {
  const story = flow?.querySelector(".ingest-story");
  if (!story || !flow.hasAttribute("data-flow-once")) return;
  let frame = 0;
  const fit = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => fitInputRail(story)); };
  fit();
  if ("ResizeObserver" in window) {
    // The story's width follows the window; the input list's height follows fonts and heading wraps.
    const ro = new ResizeObserver(fit);
    ro.observe(story);
    ro.observe(story.querySelector(".ingest-input-panel") ?? story);
  }
  else addEventListener("resize", fit);
  if (prefersCalm()) return;
  const phase = (name) => flow.dispatchEvent(new CustomEvent("flow-phase", { detail: name }));
  const caption = story.querySelector("[data-flow-caption]");
  const output = story.querySelector(".ingest-output-panel");
  const rows = [...story.querySelectorAll(".ingest-input-row")];
  const results = [...story.querySelectorAll(".ingest-result-row")];
  const enter = (el, delay, from) => el.animate([{ opacity: 0, ...from }, { opacity: 1, translate: "0 0", scale: 1 }], { duration: 600, delay, easing: EASE, fill: "backwards" });
  loopDemo(flow, "how", async (wait) => {
    flow.classList.add("is-playing");
    caption?.setAttribute("aria-live", "off"); // the stages repeat; the caption speaks again once the demo rests
    const stacked = getComputedStyle(story).gridTemplateColumns.split(" ").length < 3;
    const toward = getComputedStyle(story).direction === "rtl" ? -1 : 1;
    const [dx, dy] = stacked ? [0, 12] : [12 * toward, 0];
    // 1. Source: the rows arrive.
    phase("waiting");
    output.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: EASE });
    rows.forEach((row, i) => enter(row, 200 + i * 90, { translate: "0 8px" }));
    await wait(1800);
    // 2. Engine: the rows leave along the rail, the steps tick one by one.
    phase("loading");
    rows.forEach((row, i) => row.animate(
      [{ translate: "0 0" }, { translate: `${dx}px ${dy}px`, opacity: 0.5 }, { translate: "0 0", opacity: 1 }],
      { duration: 900, delay: i * 90, easing: EASE },
    ));
    await wait(1000);
    for (const name of ["recognizing", "rules", "matching", "categories"]) {
      phase(name);
      await wait(900);
    }
    // 3. Output: each row lands with its category, then the account updates.
    phase("transactions");
    results.forEach((row, i) => {
      enter(row, 150 + i * 90, { translate: `${-dx}px ${-dy}px` });
      const chip = row.querySelector("[data-flow-category]");
      if (chip) enter(chip, 350 + i * 90, { scale: 0.85 });
    });
    await wait(2400);
    phase("settled");
    const accounts = story.querySelector('[data-output-view="accounts"]');
    if (accounts) enter(accounts, 0, { translate: "0 8px" });
    flow.classList.remove("is-playing"); // rest on the full picture at full strength; the next pass brings the focus back
    await wait(3200);
    const out = output.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: EASE, fill: "forwards" });
    await wait(400);
    out.cancel();
  }, () => {
    flow.classList.remove("is-playing");
    phase("settled");
    caption?.setAttribute("aria-live", "polite");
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
  let at = 0;
  let shown = PLAN_MONTHS[0];
  let raf = 0;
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
  loopDemo(grid.parentElement, "plan", async (wait) => {
    await wait(3500);
    const from = shown;
    const to = shown = PLAN_MONTHS[at = (at + 1) % PLAN_MONTHS.length];
    show(to);
    const start = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - start) / 900);
      const e = 1 - (1 - p) ** 4;
      paint(mix(from.nums, to.nums, e), mix(from.line, to.line, e));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }, () => {
    // Paused or off screen: the month being shown completes at once and stays.
    cancelAnimationFrame(raf);
    paint(shown.nums, shown.line);
  });
}

const TICK_ICON = '<svg class="msg-tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

/**
 * Chapter 3's chat, in a loop while it is on screen: before each bot message Penny is typing for 800ms, the visitor's
 * message goes out and gets its sent tick, the full chat rests 2.5s, the thread fades out and plays again.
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
  loopDemo(chat, "telegram", async (wait) => {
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
    await wait(2500);
    const out = body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: EASE, fill: "forwards" });
    await wait(400);
    items.forEach((el) => el.classList.add("is-out"));
    out.cancel();
  }, () => {
    body.classList.remove("is-playing", "is-typing");
    body.style.minHeight = "";
    items.forEach((el) => el.classList.remove("is-out", "is-sending"));
  });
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

const LOCK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

/** Scales a path's coordinates, x by sx and y by sy (its numbers alternate x, y), e.g. from viewBox units to px. */
export const scalePath = (d, sx, sy) => { let i = 0; return d.replace(/-?\d*\.?\d+/g, (n) => +(n * (i++ % 2 ? sy : sx)).toFixed(1)); };

/**
 * Chapter 4: once 30% of the boundary map shows, the inbound lines draw from each service to the computer.
 * Then, while on screen, small packets keep arriving along them and the port answers each arrival (CSS, under
 * .is-flowing). Rarer outbound packets go only to the optional services; the encrypted backup carries a lock.
 */
function initPrivacy(map) {
  if (!map || prefersCalm()) return;
  map.classList.add("will-draw"); // CSS hides the lines only under this class, so without this file they show
  inView(map).then(() => map.classList.add("is-drawn"));
  const wires = map.querySelector(".privacy-wires");
  const svg = wires?.querySelector("svg");
  const routes = svg ? [...svg.querySelectorAll(".wire-track path")].map((p) => p.getAttribute("d")) : [];
  if (routes.length === 4) {
    const box = svg.viewBox.baseVal;
    const fit = () => routes.forEach((d, i) => wires.style.setProperty(`--route-${i}`, `path("${scalePath(d, wires.clientWidth / box.width, wires.clientHeight / box.height)}")`));
    if ("ResizeObserver" in window) new ResizeObserver(fit).observe(wires);
    fit();
    // Inbound: bank, cloud AI, Telegram. Outbound: cloud AI, Telegram, and the encrypted backup.
    const packet = (dir, route, n, html = "") => wires.insertAdjacentHTML("beforeend", `<span class="pk pk-${dir}${html ? " pk-lock" : ""}" style="--n:${n};offset-path:var(--route-${route})">${html}</span>`);
    [0, 1, 2].forEach((r, n) => packet("in", r, n));
    [1, 2, 3].forEach((r, n) => packet("out", r, n, r === 3 ? LOCK_ICON : ""));
  }
  createMotionToggle(map, { key: "privacy", onPlay: () => map.classList.add("is-flowing"), onPause: () => map.classList.remove("is-flowing") });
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
// Photos shown before the "+N" tile: three full rows of 16 at 1440, four rows of 6 on a phone (the tile takes the last place).
const phone = matchMedia("(max-width: 560px)");
export const peopleCap = () => (phone.matches ? 23 : 47);

function initPeople(list) {
  if (!list) return;
  const all = list.parentElement.querySelector(".cta a")?.href ?? "https://github.com/Sergey-Bar/Penny/graphs/contributors";
  const label = () => {
    observer.disconnect();
    list.querySelector(".people-more")?.remove();
    const people = [...list.children];
    const cap = people.length - peopleCap() >= 2 ? peopleCap() : people.length;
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

// The map's figures (hub-live.js) and the sample vault's scenes (life-preview.js) change every few seconds: each gets the toggle.
function initLiveToggle(frame, target, cls, key) {
  if (!frame || !target || prefersCalm()) return;
  target.classList.add(cls);
  createMotionToggle(frame, { key, onPlay: () => target.classList.remove(cls), onPause: () => target.classList.add(cls) });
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
 * the files drop into the folder. A rest after the five, then again.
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
  loopDemo(grid, "automation", async (wait) => {
    for (const [i, plate] of plates.entries()) {
      plates.forEach((p) => p.classList.toggle("is-on", p === plate));
      demos[i](plate);
      await wait(3200);
      plate.classList.remove("is-active");
    }
    plates.forEach((p) => p.classList.remove("is-on"));
    await wait(1500);
  }, () => plates.forEach((p) => p.classList.remove("is-on", "is-active")));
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
  loopDemo(stories, "one-place", async (wait) => {
    glide(true);
    await wait(11000);
    glide(false);
    await wait(11000);
  }, () => {});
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
  if (os === "mac") {
    const arch = await navigator.userAgentData?.getHighEntropyValues?.(["architecture"]).then((v) => v.architecture, () => null);
    const intel = arch === "x86" && rows.find((r) => r.href.endsWith("-x64.dmg"));
    if (intel) row.before((row = intel));
  }
  row.classList.add("is-recommended");
  row.querySelector("b").insertAdjacentHTML("beforeend", ' <span class="download-rec">מומלץ למחשב שלכם</span>');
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
const UNDER = "main :is(a, button, summary, input, select, [tabindex], .phone), footer a";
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
  const sync = () => cols.forEach((d) => { d.open = !narrow.matches; });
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
  run(initLiveToggle, hub.querySelector(".hub-scene-wrap"), hub, "is-motion-paused", "financial-map");
}
const vault = document.querySelector(".ch-1 .sample-vault.has-scene-timer");
run(initLiveToggle, vault, vault, "is-user-paused");
run(initScrollCue);
for (const el of document.querySelectorAll(".hero-stats [data-gh]")) run(countUp, el);
run(initTourAutoplay, document.querySelector(".ch-2 .product-tour"));
run(initIngest, document.querySelector(".ch-2 [data-import-flow]"));
run(initLogoWall, document.querySelector(".ch-2 .coverage-grid"));
run(initPlan, document.querySelector(".ch-3 .plan-grid"));
run(initChat, document.querySelector(".ch-3 #telegram .chat"));
run(initAsk, document.querySelector(".ch-3 #ai .ai-demo"));
run(initPrivacy, document.querySelector(".ch-4 #privacy .boundary-map"));
run(initArchitecture, document.querySelector(".ch-4 #architecture"));
run(initHood, document.querySelector(".ch-4 .hood"));
run(initPeople, document.querySelector(".ch-4 [data-contributors]"));
run(initStart, document.querySelector(".ch-5 .steps"));
run(initPlates, document.querySelector(".ch-2 .plates"));
run(initPan, document.querySelector(".ch-3 #one-place .stories"));
run(initCompare, document.querySelector(".ch-4 .compare-callout"));
run(initDownload, document.getElementById("download-dialog"));
run(initFloating);
run(initFooter, [...document.querySelectorAll("footer .foot-col")]);
