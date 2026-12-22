// The project sections on the about page: contributors and the technical deep dive. The page is complete without this file.
const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const he = root.lang.startsWith("he");
const prefersCalm = () => reduced.matches || root.classList.contains("motion-off");

/** Resolves once `ratio` of the element (or of the screen, for elements taller than it) is in view. At once when calm. */
function inView(el, ratio = 0.3) {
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
const peopleCap = () => (phone.matches ? 23 : 59);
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
      list.insertAdjacentHTML("beforeend", `<li class="people-more"><a href="${all}" aria-label="${he ? `ועוד ${more} תורמים בגיטהאב` : `${more} more contributors on GitHub`}" data-name="${he ? `ועוד ${more}` : `${more} more`}"><bdi dir="ltr">+${more}</bdi></a></li>`);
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

initArchitecture(document.querySelector("#architecture"));
initHood(document.querySelector(".hood"));
initPeople(document.querySelector("[data-contributors]"));
