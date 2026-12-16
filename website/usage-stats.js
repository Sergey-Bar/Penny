// Counts the baked [data-usage] values up once, when they first enter the viewport.
// The numbers are already in the HTML, so a failure here leaves them untouched. No fetch, no timer,
// no live counter: the snapshot is the truth and the page shows its as-of date.
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const formatter = new Intl.NumberFormat(document.documentElement.lang, {
  maximumFractionDigits: 0,
});
const nodes = [...document.querySelectorAll("[data-usage]")];

function finalValue(el) {
  const digits = (el.textContent || "").replace(/[^\d]/g, "");
  if (!digits) return null; // "early access" / "בקרוב": leave the text alone
  const value = Number(digits);
  return Number.isFinite(value) ? value : null;
}

function reveal(el) {
  const target = finalValue(el);
  if (target === null) return;
  if (reduceMotion || target === 0) {
    el.textContent = formatter.format(target);
    return;
  }
  const started = performance.now();
  const duration = 900;
  const step = (now) => {
    const progress = Math.min(1, (now - started) / duration);
    const eased = 1 - (1 - progress) ** 3;
    el.textContent = formatter.format(Math.round(target * eased));
    if (progress < 1) requestAnimationFrame(step);
    else el.textContent = formatter.format(target);
  };
  requestAnimationFrame(step);
}

if (nodes.length) {
  if (!("IntersectionObserver" in window)) {
    nodes.forEach(reveal);
  } else {
    const seen = new WeakSet();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || seen.has(entry.target)) continue;
          seen.add(entry.target);
          observer.unobserve(entry.target);
          reveal(entry.target);
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    nodes.forEach((node) => observer.observe(node));
  }
}
