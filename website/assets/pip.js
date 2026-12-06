// Pip, the app's pet, the same on every page of the site (the one source: site.js loads it, assets/site-shell.css styles
// it): 70% of its app size, in the colour the page's CSS gives .pip-pet (so it follows the theme), still until first
// opened. Its eyes follow the pointer, a press squeezes it, its antenna can be pulled and it reacts to the page.
// The face is BoopFace (MIT, see assets/boopface/LICENSE), the same component the app uses. Loaded when the browser is idle.
import "./boopface/boopface-lite.js";

const HIDE = "penny.site.pip.hidden";
const he = document.documentElement.lang.startsWith("he");
const root = document.documentElement;
const SIZE = { phone: 40, narrow: 44, wide: 56 }; // the app's medium size; the site shows it at 70%
const SCALE = 0.7;
const narrow = matchMedia("(max-width: 640px)");

const store = (area, key, value) => {
  try {
    if (value === undefined) return area.getItem(key);
    area.setItem(key, value);
  } catch {
    // storage is blocked: Pip keeps working, it just forgets on the next page
  }
  return null;
};

if (store(sessionStorage, HIDE) !== "1") {
  const T = he
    ? {
        fallback: "פיפ", label: (n) => `${n}, חיית המחמד של האפליקציה. לחיצה פותחת אותו`, hide: "להסתיר", close: "סגירה",
        lines: (n) => [
          `היי, אני ${n}. באפליקציה אני עוקב אחרי התקציב ואומר מה דורש טיפול.`,
          "העיניים שלי עוקבות אחרי העכבר.",
          "כשמקלידים, העיניים שלי הופכות לסמן.",
          "דקה בלי תזוזה ואני משתעמם.",
        ],
      }
    : {
        fallback: "Pip", label: (n) => `${n}, the app's pet. Click to open`, hide: "Hide", close: "Close",
        lines: (n) => [
          `Hi, I'm ${n}. In the app I watch the budget and say what needs attention.`,
          "My eyes follow your pointer.",
          "While you type, my eyes turn into a cursor.",
          "A minute with nothing happening and I get bored.",
        ],
      };

  const name = () => T.fallback;
  let awake = false;
  const still = () => !awake || root.classList.contains("motion-off") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  // A computed colour ("rgb(r, g, b)" or "color(srgb r g b)") as #rrggbb, the form the face takes (it paints an SVG fill).
  const toHex = (c) => {
    const n = (c.match(/[\d.]+/g) ?? []).map(Number);
    const rgb = c.startsWith("color(") ? n.slice(0, 3).map((v) => v * 255) : n.slice(0, 3);
    return "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  };
  const ink = () => toHex(getComputedStyle(wrap).color);
  const el = (tag, props, ...kids) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  };

  const wrap = el("div", { className: "pip-pet" });
  const btn = el("button", { type: "button", className: "pip-btn" });
  const face = document.createElement("boop-face");
  for (const [k, v] of Object.entries({ "auto-sleep": "0", "wake-on": "activity", "aria-hidden": "true" })) face.setAttribute(k, v);
  btn.append(face);

  // The bubble: one line, a close button and a way to hide Pip for the visit.
  const line = el("p", { className: "pip-line" });
  line.setAttribute("role", "status");
  const hideBtn = el("button", { type: "button", className: "pip-link", textContent: T.hide });
  const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const bubbleX = el("button", { type: "button", className: "pip-close pip-bubble-x", innerHTML: X });
  const bubble = el("div", { className: "pip-bubble", hidden: true }, bubbleX, line, el("div", { className: "pip-row" }, hideBtn));

  bubbleX.setAttribute("aria-label", T.close);
  wrap.append(bubble, btn);
  document.body.append(wrap);

  /** Size, colour and motion on the face. */
  function apply() {
    const px = Math.round((narrow.matches ? SIZE.phone : innerWidth < 560 ? SIZE.narrow : SIZE.wide) * SCALE);
    wrap.style.setProperty("--pip", px + "px");
    face.setAttribute("size", String(px));
    face.setAttribute("color", ink());
    face.setAttribute("motion", still() ? "reduce" : "auto");
    btn.setAttribute("aria-label", T.label(name()));
  }

  // Reactions: play one, then settle back.
  let settle;
  const react = (action, ms = 2600) => {
    if (!awake) return;
    void face.play?.(action);
    clearTimeout(settle);
    settle = setTimeout(() => void face.play?.("idle"), ms);
  };

  customElements.whenDefined("boop-face").then(() => {
    face.setPointerFollow?.(true);
    face.setPressSqueeze?.(true);
    face.setAntennaDrag?.(true);
    apply();
  });
  apply();
  narrow.addEventListener("change", apply);

  let n = 0;
  let timer;
  const closeBubble = () => {
    bubble.hidden = true;
    clearTimeout(timer);
  };
  btn.addEventListener("click", () => {
    if (!awake) {
      awake = true;
      apply();
    }
    react("love");
    const lines = T.lines(name());
    line.textContent = lines[n++ % lines.length];
    bubble.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(closeBubble, 9000);
  });
  btn.addEventListener("dblclick", () => react("random"));
  bubbleX.addEventListener("click", () => { closeBubble(); btn.focus(); });
  hideBtn.addEventListener("click", () => {
    store(sessionStorage, HIDE, "1");
    wrap.remove();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!bubble.hidden) {
      closeBubble();
      btn.focus();
    }
  });

  // Life on the page, as in the app (src/components/home/pip-life.tsx).
  // The site's theme or motion setting changed: follow it, with a surprised look for a new theme.
  new MutationObserver((records) => {
    apply();
    if (records.some((r) => r.attributeName === "data-theme")) react("surprise");
  }).observe(root, { attributes: true, attributeFilter: ["data-theme", "class"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", apply);
  // What you do on the page: a copied command or a download is a success, switching a tab gets a nod.
  document.addEventListener("click", (e) => {
    if (wrap.contains(e.target)) return;
    if (e.target.closest("[data-copy], [data-dl]")) react("success");
    else if (e.target.closest('[role="tab"]')) react("affirm");
  });
  // Typing in any field: the eyes become text cursors; a pause brings them back.
  let typing = false;
  let stop;
  window.addEventListener("keydown", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLElement) || !/^(INPUT|TEXTAREA)$/.test(t.tagName) || e.ctrlKey || e.metaKey || e.key?.length !== 1) return;
    if (!typing) {
      typing = true;
      void face.input?.(true);
    }
    clearTimeout(stop);
    stop = setTimeout(() => {
      typing = false;
      void face.input?.(false);
    }, 1500);
  });
  // Scrolling: a new mood for every screenful read, in turn, and a happy one at the end of the page.
  const MOODS = ["inspect", "affirm", "surprise", "love", "wary", "random", "success"];
  let lastY = scrollY;
  let travelled = 0;
  let mood = 0;
  let atEnd = false;
  window.addEventListener(
    "scroll",
    () => {
      travelled += Math.abs(scrollY - lastY);
      lastY = scrollY;
      const end = scrollY + innerHeight >= root.scrollHeight - 40;
      if (end && !atEnd) react("success", 3200);
      else if (travelled > innerHeight * 0.8 && !end) react(MOODS[mood++ % MOODS.length]);
      else return void (atEnd = end);
      atEnd = end;
      travelled = 0;
    },
    { passive: true },
  );
  // A minute with no pointer, key or scroll: bored glances, until something happens again.
  let idle;
  const arm = () => {
    clearTimeout(idle);
    idle = setTimeout(() => react("bored", 6000), 60_000);
  };
  for (const ev of ["pointermove", "keydown", "scroll"]) window.addEventListener(ev, arm, { passive: true });
  arm();
}
