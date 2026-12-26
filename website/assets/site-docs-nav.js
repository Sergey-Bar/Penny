// Keep the knowledge-base sub-navigation usable on a phone: bring the active tab into view,
// and collapse long sidebars/TOCs so the article starts near the top.
const active = document.querySelector('.kb-bar a[aria-current="page"]');
if (active) {
  // Scroll the strip only: scrollIntoView also moved the page, so an article opened with its title cut off.
  const strip = active.parentElement;
  const middle = (el) => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2;
  strip.scrollLeft += middle(active) - middle(strip);
}

if (window.matchMedia("(max-width: 1119px)").matches) {
  for (const item of document.querySelectorAll(".dx-side-fold, .dx-toc, .gx-toc"))
    if (item instanceof HTMLDetailsElement) item.open = false;
}
