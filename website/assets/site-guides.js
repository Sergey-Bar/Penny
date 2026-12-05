// Guide pages: the contents list folds on a phone and marks the step being read. Without this file the list stays open
// and every link still works.
const toc = document.querySelector("[data-gx-toc]");
if (toc) {
  const narrow = matchMedia("(max-width: 960px)");
  if (narrow.matches) toc.open = false;
  const links = [...toc.querySelectorAll("a[href^='#']")];
  toc.addEventListener("click", (e) => {
    if (narrow.matches && e.target.closest("a")) toc.open = false;
  });
  const byId = new Map(links.map((a) => [a.hash.slice(1), a]));
  const seen = new Set();
  const mark = () => {
    const first = links.find((a) => seen.has(a.hash.slice(1)));
    if (!first) return; // between two sections: keep the last mark
    for (const a of links)
      if (a === first) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
  };
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) seen[e.isIntersecting ? "add" : "delete"](e.target.id);
      mark();
    },
    { rootMargin: "-20% 0px -60% 0px" },
  );
  for (const id of byId.keys()) {
    const el = document.getElementById(id);
    if (el) io.observe(el);
  }
}

// Copy buttons work only with this script, so they appear only with it; the command itself is always selectable.
for (const btn of document.querySelectorAll(".gx-cmd .copy-btn[hidden]")) btn.hidden = false;
