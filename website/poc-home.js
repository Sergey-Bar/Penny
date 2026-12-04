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
  const tick = (now) => {
    if (el.textContent !== shown) return; // gh-stats wrote a fresher number meanwhile
    const p = Math.min(1, (now - start) / durationMs);
    shown = el.textContent = unit + numbers.format(Math.round(target * (1 - (1 - p) ** 4)));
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

const EASE = "cubic-bezier(.16,1,.3,1)";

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
 * Chapter 2's authored moment: once 30% of the pipeline shows, the rows travel source → engine → output,
 * the four steps tick, and each row lands with its category. One pass, done in about 1.4s; then it rests settled.
 * The markup opts out of showcase.js's loop (data-flow-once); its stages are driven here through "flow-phase" events.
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
  const phase = (name) => flow.dispatchEvent(new CustomEvent("flow-phase", { detail: name }));
  // showcase.js shows one output view at a time; at rest this page keeps the sorted rows beside the updated account.
  const settle = () => {
    flow.classList.remove("will-ingest");
    phase("settled");
    story.querySelector('[data-output-view="transactions"]')?.removeAttribute("hidden");
  };
  if (prefersCalm()) return settle();
  flow.classList.add("will-ingest");
  inView(flow).then(() => {
    if (prefersCalm()) return settle();
    const stacked = getComputedStyle(story).gridTemplateColumns.split(" ").length < 3;
    const toward = getComputedStyle(story).direction === "rtl" ? -1 : 1;
    const [dx, dy] = stacked ? [0, 12] : [12 * toward, 0];
    flow.classList.remove("will-ingest"); // the streaks draw (CSS transitions)
    phase("loading");
    story.querySelectorAll(".ingest-input-row").forEach((row, i) => row.animate(
      [{ translate: "0 0" }, { translate: `${dx}px ${dy}px`, opacity: 0.5 }, { translate: "0 0", opacity: 1 }],
      { duration: 600, delay: i * 60, easing: EASE },
    ));
    ["recognizing", "rules", "matching", "categories"].forEach((name, i) => setTimeout(() => phase(name), 150 + i * 150));
    setTimeout(() => {
      settle();
      story.querySelectorAll(".ingest-result-row").forEach((row, i) => {
        row.animate([{ opacity: 0, translate: `${-dx}px ${-dy}px` }, { opacity: 1, translate: "0 0" }], { duration: 400, delay: i * 50, easing: EASE, fill: "backwards" });
        row.querySelector("[data-flow-category]")?.animate([{ opacity: 0, scale: 0.85 }, { opacity: 1, scale: 1 }], { duration: 400, delay: 100 + i * 50, easing: EASE, fill: "backwards" });
      });
      story.querySelector('[data-output-view="accounts"]')?.animate([{ opacity: 0, translate: "0 8px" }, { opacity: 1, translate: "0 0" }], { duration: 400, delay: 150, easing: EASE, fill: "backwards" });
    }, 750);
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

/** Chapter 3, plan: once 30% of a card's picture shows, its line draws or its bars fill, each card on its own. */
function initPlan(grid) {
  if (!grid || prefersCalm()) return;
  for (const viz of grid.querySelectorAll(".plan-viz")) {
    viz.classList.add("will-draw"); // CSS hides the line and bars only under this class, so without this file they show
    inView(viz).then(() => viz.classList.add("is-drawn"));
  }
  // Each figure counts from its first visible pixel, so nobody sees the final value drop back to zero.
  for (const el of grid.querySelectorAll(".plan-preview-label strong")) inView(el, 0.01).then(() => countUp(el, 1200));
}

/**
 * Chapter 3's authored moment: the bot is typing for 400ms, then today's chat arrives bubble by bubble,
 * all of it in place 1.4s after half of the thread shows. The dots only move during that moment.
 */
function initChat(chat) {
  const body = chat?.querySelector(".chat-body");
  if (!body || prefersCalm()) return;
  body.classList.add("will-chat");
  inView(body, 0.5).then(() => {
    body.classList.remove("will-chat");
    if (prefersCalm()) return;
    body.classList.add("is-typing");
    body.querySelectorAll(":scope > :is(.day, .msg)").forEach((el, i) => el.animate(
      [{ opacity: 0, translate: "0 8px" }, { opacity: 1, translate: "0 0" }],
      { duration: 400, delay: 400 + i * 120, easing: EASE, fill: "backwards" },
    ));
    setTimeout(() => body.classList.remove("is-typing"), 1400);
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

/** Chapter 4's authored moment: once 30% of the boundary map shows, the inbound lines draw from each service to the computer. */
function initPrivacy(map) {
  if (!map || prefersCalm()) return;
  map.classList.add("will-draw"); // CSS hides the lines only under this class, so without this file they show
  inView(map).then(() => map.classList.add("is-drawn"));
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

/**
 * Contributors show as photos only: each photo carries the person's name (alt and tooltip), the visible name is
 * dropped from the accessible name so it is not read twice. Re-run when gh-stats.js swaps in the live list.
 */
function initPeople(list) {
  if (!list) return;
  const label = () => {
    for (const a of list.querySelectorAll("a")) {
      const name = a.querySelector("b");
      const img = a.querySelector("img");
      if (!name || !img) continue;
      img.alt = a.title = name.textContent;
      name.setAttribute("aria-hidden", "true");
      img.src = img.src.replace(/([?&]s=)128\b/, "$1256"); // crisp at 2x for the larger tiles
    }
  };
  label();
  new MutationObserver(label).observe(list, { childList: true });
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
initPlan(document.querySelector(".ch-3 .plan-grid"));
initChat(document.querySelector(".ch-3 #telegram .chat"));
initAsk(document.querySelector(".ch-3 #ai .ai-demo"));
initPrivacy(document.querySelector(".ch-4 #privacy .boundary-map"));
initArchitecture(document.querySelector(".ch-4 #architecture"));
initPeople(document.querySelector(".ch-4 [data-contributors]"));
