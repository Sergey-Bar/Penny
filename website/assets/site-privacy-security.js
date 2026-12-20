// Privacy & security: plays the short security-flow illustration while it is in view and marks the
// current section in the sticky table of contents. Without JS (or with reduced motion) the diagram is static.
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const motion = document.querySelector("[data-ps-motion]");

if (motion) {
  const toggle = motion.querySelector("[data-ps-motion-toggle]");
  const label = motion.querySelector("[data-ps-motion-label]");
  const playLabel = toggle?.dataset.labelPlay ?? "";
  const pauseLabel = toggle?.dataset.labelPause ?? "";
  let inView = false;
  let playing = !reducedMotion.matches;
  let userPaused = false;

  const applyMotion = () => {
    const on = playing && inView && !reducedMotion.matches;
    motion.classList.toggle("is-playing", on);
    if (!toggle) return;
    toggle.setAttribute("aria-pressed", String(playing));
    if (label) label.textContent = playing ? pauseLabel : playLabel;
  };

  if (toggle && !reducedMotion.matches) {
    toggle.addEventListener("click", () => {
      userPaused = playing;
      playing = !playing;
      applyMotion();
    });
  }

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries.some((entry) => entry.isIntersecting);
        if (inView && !userPaused && !reducedMotion.matches) playing = true;
        applyMotion();
      },
      { threshold: 0.25 },
    );
    observer.observe(motion);
  } else {
    inView = true;
    applyMotion();
  }

  reducedMotion.addEventListener?.("change", () => {
    if (reducedMotion.matches) {
      playing = false;
      motion.classList.remove("is-playing");
    } else if (!userPaused) {
      playing = true;
    }
    applyMotion();
  });
}

const toc = document.querySelector(".ps-toc");
if (toc && "IntersectionObserver" in window) {
  const links = new Map(
    [...toc.querySelectorAll('a[href^="#"]')].map((link) => [
      link.getAttribute("href").slice(1),
      link,
    ]),
  );
  const sections = [...links.keys()].map((id) => document.getElementById(id)).filter(Boolean);
  if (sections.length) {
    const setCurrent = (id) => {
      for (const [key, link] of links) {
        if (key === id) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      }
    };
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target?.id) setCurrent(visible.target.id);
      },
      { rootMargin: "-25% 0px -60% 0px", threshold: [0.05, 0.25, 0.5] },
    );
    for (const section of sections) observer.observe(section);
  }
}
