// The homepage: scroll scenes, the fee calculator and the motion switch. Native scrolling throughout; the page reads whole
// without this file. One file for every language: words come from the page, and directions follow it.
import { makeVault } from "./site-home-scene.js";

const root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (p, a, b) => clamp((p - a) / (b - a));
const io = (x) => (x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const lerp = (a, b, k) => a + (b - a) * k;
const calm = () => root.classList.contains("calm");
const DIR = root.dir === "rtl" ? 1 : -1; // the first half of the headline leaves towards the reading start
const shekel = (n) => "₪" + Math.round(n).toLocaleString("en-US");

/* ---------- motion switch ---------- */
const toggle = $(".motion");
toggle.setAttribute("aria-pressed", calm());
toggle.addEventListener("click", () => $('[data-a11y="stopMotion"]')?.click());
document.addEventListener("penny:motion-change", () => { // sent by site.js: this button, its menu or the device setting
  // not .motion-off: site.js sets that from the stored choice before it clears it, so it lags one click behind
  const off = root.classList.contains("a11y-no-motion") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  toggle.setAttribute("aria-pressed", off);
  if (off === calm()) return;
  root.classList.toggle("calm", off); root.classList.remove("intro");
  if (off) free();
  reset(); measure(); wake();
});

/* ---------- opening ---------- */
const born = performance.now();
let opened = calm() ? -1e9 : born + 1000; // when the doors have parted enough for the coins to fly
const skip = () => { if (root.classList.contains("intro")) { root.classList.remove("intro"); opened = Math.min(opened, performance.now()); } };
for (const e of ["pointerdown", "keydown", "wheel", "touchmove"]) addEventListener(e, skip, { once: true, passive: true });
setTimeout(skip, 2600);

/* ---------- elements ---------- */
/** Wraps each word of a sentence so it can light up on its own; the text itself is unchanged. */
function split(el) {
  const spans = el.textContent.trim().split(/\s+/).map((word) => Object.assign(document.createElement("span"), { className: "w", textContent: word }));
  el.replaceChildren(...spans.flatMap((span, i) => (i ? [" ", span] : [span])));
  return spans;
}
const stage = $(".stage"), canvas = $(".scene"), screen_ = $(".screen"), title = $(".stage h1"), mid = $(".mid"), foot = $(".hero-foot");
const fall = $(".fallback"), leaves = $$(".fallback i");
const wa = $(".wa"), wb = $(".wb");
const banks = $(".banks"), tiles = $$(".tiles li"), panels = $$(".panel"), privacy = $(".privacy"), words = split($(".lit")), close_ = $(".close"), halves = $$(".half"), pull_ = $(".tiles");
const noGl = () => { scene = null; root.classList.add("no-gl"); };
let scene = makeVault(canvas, noGl);
if (!scene) noGl();

let home = { cx: 0, cy: 0, side: 1 }, box = { w: 1, h: 1 };
const moved = [wa, wb, mid, foot, screen_, pull_, ...tiles, ...panels, ...halves];
function reset() { for (const el of moved) el.removeAttribute("style"); for (const w of words) w.style.removeProperty("--on"); }
function measure() {
  for (const el of [wa, wb]) el.style.transform = "";
  // The vault stands in the room under the headline; on a phone that room ends at the copy.
  const pin = $(".stage .pin").getBoundingClientRect(), top = title.getBoundingClientRect().bottom - pin.top, phone = innerWidth <= 760;
  const room = (phone ? foot.offsetTop : innerHeight) - top;
  home = { cx: root.clientWidth / 2, cy: top + room * (phone ? .47 : .45), side: Math.min(room * (phone ? .56 : .56), innerWidth * .46) };
  box = { w: screen_.offsetWidth, h: screen_.offsetHeight };
  scene?.resize();
}

/* ---------- loop ---------- */
const progress = (el) => { const r = el.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight)); };
const near = (el) => { const r = el.getBoundingClientRect(); return r.top < innerHeight * 1.2 && r.bottom > -innerHeight * .2; };
const eased = new Map();
const follow = (key, to, k) => { const from = eased.get(key) ?? to, v = Math.abs(to - from) < .0004 ? to : lerp(from, to, k); eased.set(key, v); return v; };
let mx = 0, my = 0, running = false, lastT = 0;
addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; } }, { passive: true });

function frame(now) {
  const dt = Math.min(50, now - lastT || 16); lastT = now;
  const k = 1 - Math.exp(-dt / 90), still = calm();
  let live = false;

  if (near(stage)) {
    const p = still ? 0 : follow("stage", progress(stage), k);
    const part = io(seg(p, 0, .22)), grow = io(seg(p, .06, .42)), pull = seg(p, .14, .46), crack = io(seg(p, .4, .54)), open = io(seg(p, .52, .84));
    if (!still) {
      wa.style.transform = `translateX(${DIR * part * 100}vw)`; wb.style.transform = `translateX(${-DIR * part * 100}vw)`;
      foot.style.transform = `translateY(${part * 130}%)`; foot.style.visibility = part > .98 ? "hidden" : "";
      const midIn = io(seg(p, .21, .3)), midOut = io(seg(p, .42, .52));
      mid.style.opacity = midIn * (1 - midOut); mid.style.transform = `translateY(${(1 - midIn) * 60 - midOut * 60}px)`;
      screen_.style.visibility = open > .002 ? "visible" : "hidden";
      screen_.style.clipPath = `inset(0 ${50 - open * 50}% round 28px)`;
      screen_.style.transform = `scale(${lerp(.94, 1, open)})`;
    }
    {
      const W = root.clientWidth, H = still ? innerHeight : $(".pin", stage).clientHeight;
      const midSide = Math.min(H * .44, W * .62), side = lerp(lerp(home.side, midSide, grow), box.h * 1.06, io(seg(p, .4, .56)));
      const cy = lerp(lerp(home.cy, H * .65, grow), H / 2, io(seg(p, .4, .56)));
      const unit = side / 1.24, face = io(seg(p, .2, .42));
      const split = -.012 * (1 - crack) + crack * .03 + open * (Math.max(box.w / 2, W / 2) * 1.35) / unit;
      const burst = still ? 1 : clamp((now - opened) / 1500), t = still ? 2 : now / 1000;
      const tx = follow("mx", still ? 0 : mx, k * .5), ty = follow("my", still ? 0 : my, k * .5);
      const turn = (1 - face), spin = (1 - (1 - burst) ** 4);
      const cx = lerp(home.cx, W / 2, grow);
      if (!scene) { // no WebGL: the same two leaves, flat, on the same path
        const z = side / 200;
        fall.style.transform = `translate(${cx}px,${cy}px) scale(${z})`;
        leaves[0].style.transform = `translateX(${-split * unit / z}px)`; leaves[1].style.transform = `translateX(${split * unit / z}px)`;
      } else scene.draw({ t, cx, cy, side: side * lerp(.8, 1, spin), split, glow: crack,
        shine: .4 * (1 - grow) * spin, yaw: turn * (-.5 + (1 - spin) * .5 + Math.sin(t * .5) * .08 + tx * .4), pitch: turn * (.13 * spin + Math.sin(t * .37) * .02 + ty * .1),
        burst, pull });
    }
    live = !still;
  }
  if (!still) {
    if (near(banks)) {
      const r = banks.getBoundingClientRect(), p = follow("banks", clamp((innerHeight * .7 - r.top) / (r.height - innerHeight * .5)), k);
      // Rows slide in from opposite sides, spread wide and never overlapping, then the gaps close into one slab.
      const cols = innerWidth <= 1000 ? 3 : 6, join = io(seg(p, .62, .8));
      tiles.forEach((el, i) => {
        const row = Math.floor(i / cols), col = i % cols, e = io(seg(p, .02 + row * .03, .6 + row * .03)), q = 1 - e, side = row % 2 ? 1 : -1;
        const gap = 10 * (1 - join);
        el.style.transform = `translate(${DIR * ((cols - 1) / 2 - col) * (q * innerWidth * .16 + gap) + side * q * innerWidth * .62}px,${(row - (tiles.length / cols - 1) / 2) * gap}px)`;
        el.style.opacity = .25 + .75 * e;
      });
      pull_.style.setProperty("--join", join.toFixed(3));
      live = true;
    }
    if (near($(".stack"))) {
      panels.forEach((el, i) => { // a panel steps back as the next one covers it
        const next = panels[i + 1]; if (!next) return;
        const c = clamp(1 - (next.getBoundingClientRect().top - 88) / innerHeight); el.style.transform = `scale(${1 - c * .06})`;
      });
      live = true;
    }
    if (near(privacy)) {
      const p = follow("privacy", progress(privacy), k) * 1.25 * (words.length + 3);
      words.forEach((el, i) => el.style.setProperty("--on", clamp((p - i) / 3).toFixed(3)));
      live = true;
    }
    if (near(close_)) {
      const p = follow("close", clamp(1 - (close_.getBoundingClientRect().bottom - innerHeight) / close_.offsetHeight), k), shut = io(seg(p, .3, .86));
      halves[0].style.transform = `translateX(${(1 - shut) * 101}%)`; halves[1].style.transform = `translateX(${(shut - 1) * 101}%)`;
      live = true;
    }
  }
  if (live && !document.hidden) requestAnimationFrame(frame); else running = false;
}
function wake() { if (!running) { running = true; requestAnimationFrame(frame); } }
addEventListener("scroll", wake, { passive: true });
document.addEventListener("visibilitychange", wake);
addEventListener("resize", () => { measure(); wake(); });
measure(); wake();
document.fonts?.ready.then(() => { measure(); wake(); });

/* ---------- fees ---------- */
const fb = $("#f-b"), ff = $("#f-f"), fy = $("#f-y"), lost = $(".lost");
const RETURN = 0.04;
const grown = (b, rate, y) => b * (1 + rate) ** y;
let shown = 0, tween = 0;
function fees() {
  const b = +fb.value, f = ff.value / 100, y = +fy.value;
  for (const el of [fb, ff, fy]) el.style.setProperty("--p", `${(el.value - el.min) / (el.max - el.min) * 100}%`);
  $("#o-b").value = shekel(b); $("#o-f").value = (+ff.value).toFixed(2) + "%"; $("#o-y").value = y;
  const gross = grown(b, RETURN, y), net = grown(b, RETURN - f, y);
  $("#o-g").textContent = shekel(gross); $("#o-n").textContent = shekel(net);
  const X = (i) => i / 32 * 640, Y = (v) => 236 - (v - b * .9) / (gross - b * .9) * 228;
  const line = (r) => Array.from({ length: 33 }, (_, i) => `${X(i)} ${Y(grown(b, r, y * i / 32)).toFixed(1)}`);
  const a = line(RETURN), c = line(RETURN - f);
  $(".gross").setAttribute("d", "M" + a.join("L")); $(".net").setAttribute("d", "M" + c.join("L")); $(".gap").setAttribute("d", "M" + a.join("L") + "L" + c.reverse().join("L") + "Z");
  const to = gross - net, from = shown, t0 = performance.now(); cancelAnimationFrame(tween);
  if (calm()) { shown = to; lost.textContent = shekel(to); return; }
  (function step(now) { const e = 1 - (1 - clamp((now - t0) / 350)) ** 4; shown = lerp(from, to, e); lost.textContent = shekel(shown); if (e < 1) tween = requestAnimationFrame(step); })(t0);
}
for (const el of [fb, ff, fy]) el.addEventListener("input", fees);
fees();

/* ---------- life stages: without this file every list shows; with it one at a time (site.js runs the tabs) ---------- */
for (const card of $$(".life-card").slice(1)) card.hidden = true;

/* ---------- panels: each plays once, when most of it shows ---------- */
const big = $(".big"), day = $("#day"), next = $(".next");
const DAYS = [[0, 24680], [8, 24300], [14, 20900], [21, 18596], [22, 18596], [25, 31500], [40, 30900], [49, 27600], [53, 41800], [66, 41100], [77, 37900], [82, 54900], [89, 54591]];
const balance = (d) => { const i = Math.max(1, DAYS.findIndex(([x]) => x >= d)), [a, va] = DAYS[i - 1], [b, vb] = DAYS[i], k = (d - a) / (b - a); return lerp(va, vb, k * k * (3 - 2 * k)); };
const px = (d) => d / 89 * 1000, py = (v) => 280 - (v - 12000) / 46000 * 260;
const curve = "M" + Array.from({ length: 179 }, (_, i) => `${px(i / 2).toFixed(1)} ${py(balance(i / 2)).toFixed(1)}`).join("L");
$(".line").setAttribute("d", curve); $(".area").setAttribute("d", curve + "L1000 300L0 300Z");
const date = new Intl.DateTimeFormat(root.lang, { day: "numeric", month: "long", timeZone: "UTC" });
function pick() {
  const d = +day.value, v = balance(d), x = d / 89 * 100, when = date.format(Date.UTC(2026, 11, 19 + d));
  next.style.setProperty("--x", x + "%"); next.style.setProperty("--y", py(v) / 300 * 100 + "%"); next.style.setProperty("--shift", -x + "%");
  $(".tip b").textContent = shekel(v); $(".tip span").textContent = when; day.setAttribute("aria-valuetext", `${when}, ${shekel(v)}`);
}
let touched = false;
day.addEventListener("input", () => { touched = true; pick(); });
pick();
function play(panel) {
  panel.classList.add("go");
  if (calm()) return;
  const t0 = performance.now();
  if (panel.contains(big)) (function step(now) { const e = io(clamp((now - t0) / 1500)); big.textContent = shekel(lerp(+big.dataset.from, +big.dataset.to, e)); if (e < 1 && !calm()) requestAnimationFrame(step); else big.textContent = shekel(+big.dataset.to); })(t0);
  if (panel.contains(day)) (function step(now) { if (touched) return; const e = calm() ? 1 : io(clamp((now - t0) / 2200)); day.value = lerp(0, 53, e); pick(); if (e < 1) requestAnimationFrame(step); })(t0);
}
const seen = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { seen.unobserve(e.target); play(e.target); } }, { threshold: .55 });
for (const el of panels) seen.observe(el);

/* ---------- price: the most expensive app counts down to ours ---------- */
const zero = $(".zero"), num = $(".zero .n");
function free() { num.textContent = "0"; zero.classList.remove("long"); $(".prices").classList.add("go"); }
if (!calm()) {
  num.textContent = "528"; zero.classList.add("long");
  new IntersectionObserver(([e], ob) => {
    if (!e.isIntersecting) return;
    ob.disconnect(); if (calm()) return;
    $(".prices").classList.add("go");
    const t0 = performance.now() + 350;
    (function step(now) {
      if (calm()) return free();
      const p = clamp((now - t0) / 1500), v = Math.round(528 * (1 - io(p)));
      if (v) { num.textContent = v; return requestAnimationFrame(step); }
      free(); zero.animate([{ transform: "scale(.62)" }, { transform: "none" }], { duration: 900, easing: "cubic-bezier(.22,1,.36,1)" });
    })(performance.now());
  }, { threshold: .5 }).observe(zero);
}
