// Keep the knowledge-base sub-navigation usable on a phone: bring the active tab into view,
// and collapse long sidebars/TOCs so the article starts near the top.
const active = document.querySelector('.kb-bar a[aria-current="page"]');
if (active) active.scrollIntoView({ inline: "center", block: "nearest" });

if (window.matchMedia("(max-width: 1119px)").matches) {
  for (const item of document.querySelectorAll(".dx-side-fold, .dx-toc, .gx-toc"))
    if (item instanceof HTMLDetailsElement) item.open = false;
}
