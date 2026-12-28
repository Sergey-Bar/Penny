// Page behaviour shared by both languages: the mobile menu, tab sets and copy buttons.
const he = document.documentElement.lang.startsWith("he");
const ru = document.documentElement.lang.startsWith("ru");
const fr = document.documentElement.lang.startsWith("fr");

// Mobile menu: a disclosure. Escape or picking a link closes it and returns focus to the button.
const menuBtn = document.querySelector(".menu-btn");
const menu = menuBtn && document.getElementById(menuBtn.getAttribute("aria-controls"));
if (menuBtn && menu) {
  const set = (open, focus) => {
    menuBtn.setAttribute("aria-expanded", open);
    menu.hidden = !open;
    // Modal while open: the page behind the sheet is out of reach of Tab and of assistive tech.
    for (const el of document.body.children)
      if (el !== menu.closest("header") && !el.matches("script")) el.inert = open;
    if (!open && focus) menuBtn.focus();
  };
  menuBtn.addEventListener("click", () => set(menuBtn.getAttribute("aria-expanded") !== "true"));
  menu.addEventListener("click", (e) => e.target.closest("a") && set(false));
  document.addEventListener(
    "keydown",
    (e) => e.key === "Escape" && !menu.hidden && set(false, true),
  );
  matchMedia("(min-width: 1041px)").addEventListener("change", (e) => e.matches && set(false));
}

// Tabs: one panel at a time; arrow keys move between tabs (mirrored in RTL), Home and End jump.
for (const list of document.querySelectorAll('[role="tablist"]')) {
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const pick = (t, focus) => {
    for (const x of tabs) {
      const on = x === t;
      x.setAttribute("aria-selected", on);
      x.tabIndex = on ? 0 : -1;
      document.getElementById(x.getAttribute("aria-controls")).hidden = !on;
    }
    if (focus) t.focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => {
      pick(t);
      // A tab that names a hash can be linked to and shared.
      if (t.dataset.tabHash) history.replaceState(null, "", `#${t.dataset.tabHash}`);
    });
    t.addEventListener("keydown", (e) => {
      const vertical = list.getAttribute("aria-orientation") === "vertical";
      const flip = document.dir === "rtl" ? -1 : 1;
      const dir = {
        ArrowRight: flip,
        ArrowLeft: -flip,
        ...(vertical && { ArrowDown: 1, ArrowUp: -1 }),
      }[e.key];
      if (e.key === "Home") pick(tabs[0], true);
      else if (e.key === "End") pick(tabs.at(-1), true);
      else if (dir) pick(tabs[(i + dir + tabs.length) % tabs.length], true);
      else return;
      e.preventDefault();
    });
  });
  const openFromHash = () => {
    const linked = tabs.find((x) => x.dataset.tabHash && `#${x.dataset.tabHash}` === location.hash);
    if (linked) pick(linked);
  };
  addEventListener("hashchange", openFromHash);
  openFromHash();
  // A shared link to a tab lands on that tab's content, not on the page head above it.
  const landed = tabs.find((x) => x.dataset.tabHash && `#${x.dataset.tabHash}` === location.hash);
  if (landed)
    document
      .getElementById(landed.getAttribute("aria-controls"))
      .scrollIntoView({ block: "start" });
}

// A control elsewhere on the page can open a tab (the offer tiles do).
for (const opener of document.querySelectorAll("[data-tab-target]")) {
  opener.addEventListener("click", () => {
    const tab = document.getElementById(opener.dataset.tabTarget);
    tab?.click();
    tab?.scrollIntoView({ block: "start", behavior: "smooth" });
  });
}

// Long comparison tables on the offers page: a phone shows six rows and a button for the rest (site-offers.css).
for (const box of document.querySelectorAll(".ox-panel .ox-table")) {
  const rows = box.querySelectorAll("tbody tr").length;
  if (rows <= 6) continue;
  box.classList.add("is-folded");
  const more = document.createElement("button");
  more.type = "button";
  more.className = "ox-more-rows";
  more.textContent = he
    ? `להשוואה המלאה (עוד ${rows - 6})`
    : ru
      ? `Всё сравнение (ещё ${rows - 6})`
      : `Full comparison (${rows - 6} more)`;
  more.addEventListener("click", () => {
    box.classList.remove("is-folded");
    more.remove();
    box.focus({ preventScroll: true }); // the button is gone: keep the keyboard on the table
  });
  box.after(more);
}

// Copy buttons next to install commands.
for (const btn of document.querySelectorAll("[data-copy]")) {
  const label = btn.textContent;
  btn.setAttribute("aria-live", "polite"); // so "Copied" is read out
  btn.addEventListener("click", async () => {
    const text = btn.dataset.copy || btn.parentElement.querySelector("pre").textContent.trim(); // a code on the button itself, or the command next to it
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = he ? "הועתק" : ru ? "Скопировано" : fr ? "Copié" : "Copied";
    } catch {
      btn.textContent = he
        ? "לא הועתק"
        : ru
          ? "Не скопировано"
          : fr
            ? "Échec de la copie"
            : "Copy failed";
    }
    setTimeout(() => (btn.textContent = label), 1800);
  });
}

// Popovers in the top bar (features, language and theme): each is a <details>, closed by a click outside it,
// by Escape, or by opening the other one.
const pops = [...document.querySelectorAll(".nav details")];
document.addEventListener("click", (e) => {
  for (const d of pops) if (!d.contains(e.target)) d.open = false;
});
document.addEventListener("keydown", (e) => {
  const d = e.key === "Escape" && pops.find((x) => x.open);
  if (!d) return;
  d.open = false;
  d.querySelector("summary").focus();
});

// Language: following any link to the other language is a pick, and so is choosing one in the control.
// Auto forgets the pick and reloads, so lang.js in <head> can send the visitor where their browser points.
const LANG = "penny.site.lang";
const saveLang = (v) => {
  try {
    if (v) localStorage.setItem(LANG, v);
    else localStorage.removeItem(LANG);
  } catch {} // storage blocked: the pick lasts for this click only
};
const markLang = (v) => {
  for (const b of document.querySelectorAll("[data-lang-control] [data-lang]"))
    if (b.dataset.lang === v) b.setAttribute("aria-current", "true");
    else b.removeAttribute("aria-current");
  const current = document.documentElement.lang.startsWith("en")
    ? "English"
    : document.documentElement.lang.startsWith("ru")
      ? "Русский"
      : document.documentElement.lang.startsWith("fr")
        ? "Français"
        : "עברית";
  for (const el of document.querySelectorAll("[data-lang-value]")) el.textContent = current;
};
let savedLang = null;
try {
  savedLang = localStorage.getItem(LANG);
} catch {}
for (const b of document.querySelectorAll('[data-lang="auto"]')) b.hidden = false;
markLang(
  savedLang === "he" || savedLang === "en" || savedLang === "ru" || savedLang === "fr"
    ? savedLang
    : "auto",
);
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[hreflang], [data-lang]");
  if (!a) return;
  const v = a.dataset.lang || a.hreflang;
  if (v === "auto") {
    saveLang(null);
    location.reload();
    return;
  }
  saveLang(v);
  a.closest("details.pref-menu")?.removeAttribute("open");
  if (a.dataset.lang && v === document.documentElement.lang) {
    e.preventDefault();
    markLang(v);
  } // already here
});

// The automated-tests list is a real dialog: hidden by default, opened only from the proof strip.
const testsDialog = document.getElementById("tests-dialog");
if (testsDialog) {
  for (const trigger of document.querySelectorAll("[data-tests-open]"))
    trigger.addEventListener("click", () => {
      if (typeof testsDialog.showModal === "function") testsDialog.showModal();
      else testsDialog.setAttribute("open", "");
    });
  testsDialog
    .querySelector("[data-tests-close]")
    ?.addEventListener("click", () => testsDialog.close());
  testsDialog.addEventListener("click", (e) => {
    if (e.target === testsDialog) testsDialog.close();
  });
}
// The download sheet: one entry point, the right file for this machine, every option in one place.
const downloadDialog = document.getElementById("download-dialog");
if (downloadDialog) {
  const ua = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent;
  const mac = /mac/i.test(ua);
  const os =
    /android|iphone|ipad/i.test(navigator.userAgent) || (mac && navigator.maxTouchPoints > 1)
      ? null
      : mac
        ? "mac"
        : /linux|x11|cros|chrome os/i.test(ua)
          ? "linux"
          : /win/i.test(ua)
            ? "win"
            : null;
  const options = downloadDialog.querySelector(".download-options");
  // Put this system first, then the exact chip when the browser exposes it. Safari and Firefox on
  // macOS cannot tell Intel from Apple silicon, so both Mac rows stay visible instead of guessing.
  const reorder = (arch) => {
    if (!os || !options) return;
    const matching = [...options.querySelectorAll(`[data-os="${os}"]`)];
    const exact = arch ? matching.filter((row) => row.dataset.arch === arch) : [];
    options.prepend(...exact, ...matching.filter((row) => !exact.includes(row)));
    downloadDialog.dataset.os = os;
    if (arch) downloadDialog.dataset.arch = arch;
  };
  reorder(null);
  if (mac && navigator.userAgentData?.getHighEntropyValues) {
    navigator.userAgentData
      .getHighEntropyValues(["architecture"])
      .then((values) => {
        const arch =
          values.architecture === "x86" ? "x64" : values.architecture === "arm" ? "arm64" : null;
        if (arch) reorder(arch);
      })
      .catch(() => {});
  }
  for (const trigger of document.querySelectorAll("[data-download-open]"))
    trigger.addEventListener("click", (event) => {
      if (typeof downloadDialog.showModal !== "function") return; // no dialog: keep the install-page fallback
      event.preventDefault();
      downloadDialog.showModal();
    });
  downloadDialog
    .querySelector("[data-download-close]")
    ?.addEventListener("click", () => downloadDialog.close());
  downloadDialog.addEventListener("click", (e) => {
    if (e.target === downloadDialog) downloadDialog.close();
  });
  for (const option of downloadDialog.querySelectorAll(".download-option"))
    option.addEventListener("click", () => setTimeout(() => downloadDialog.close(), 120));
  featureDownload(downloadDialog).catch(() => {}); // without it every row stays the quiet kind
}

/**
 * The file for this machine becomes the sheet's large card: what it is, its version, chip and size (site.css styles it).
 * Chromium can tell an Intel Mac from Apple silicon. Safari and Firefox cannot, so there the Apple silicon file is
 * offered as the common Mac build instead of being labelled as the exact match.
 */
async function featureDownload(dialog) {
  const os = dialog.dataset.os;
  const rows = os ? [...dialog.querySelectorAll(`.download-option[data-os="${os}"]`)] : [];
  let row = rows[0];
  if (!row) return;
  let certain = os !== "mac";
  if (os === "mac") {
    const arch = await navigator.userAgentData?.getHighEntropyValues?.(["architecture"]).then(
      (v) => (v.architecture === "x86" ? "x64" : v.architecture === "arm" ? "arm64" : null),
      () => null,
    );
    const exact = arch && rows.find((r) => r.dataset.arch === arch);
    if (exact) {
      certain = true;
      row = exact;
      row.parentNode.prepend(row);
    }
  }
  const span = (className, textContent) =>
    Object.assign(document.createElement("span"), { className, textContent });
  const name = row.querySelector("b").firstChild.textContent.trim();
  const copy = row.querySelector(".download-copy");
  const meta = Object.assign(span("download-meta", row.dataset.arch || ""), { dir: "ltr" });
  row.classList.add("is-recommended");
  copy.prepend(
    span(
      "download-rec",
      certain
        ? he
          ? "מתאים למחשב שלכם"
          : ru
            ? "Подходит вашему компьютеру"
            : "Right for your computer"
        : he
          ? "הגרסה הנפוצה ל-Mac"
          : ru
            ? "Для большинства Mac"
            : "Most Macs",
    ),
  );
  copy.append(meta);
  row.append(
    span(
      "download-cta",
      he ? `הורדה ל-${name}` : ru ? `Скачать для ${name}` : `Download for ${name}`,
    ),
  );
  row.nextElementSibling?.before(
    Object.assign(document.createElement("p"), {
      className: "download-others",
      textContent: he ? "מערכות אחרות" : ru ? "Другие системы" : "Other systems",
    }),
  );
  const release = await latestRelease();
  const file = `${release.tag_name}`.replace(/^v/, "");
  const wanted = {
    win: `Penny-${file}-installer-win32-x64.exe`,
    mac: `Penny-${file}-installer-darwin-${row.dataset.arch}.tar.gz`,
    linux: `Penny-${file}-installer-linux-x64.tar.gz`,
  }[os];
  const size = release.assets?.find((x) => x.name === wanted)?.size; // no size beats a wrong one
  meta.textContent = [
    release.tag_name,
    row.dataset.arch,
    size && `${Math.round(size / 1048576)} MB`,
  ]
    .filter(Boolean)
    .join(" · ");
}

// Downloads follow the latest published release. The markup carries stable fallbacks (the releases
// page); this fills the exact asset URLs and the version from assets/github.json, a snapshot the site
// build writes, so the page never calls GitHub.
async function latestRelease() {
  const r = await fetch(new URL("assets/github.json", import.meta.url));
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()).latest;
}
const downloadFiles = [...document.querySelectorAll("[data-download-file]")];
const versionLabels = [...document.querySelectorAll("[data-release-version]")];
if (downloadFiles.length || versionLabels.length) {
  latestRelease()
    .then((release) => {
      const v = String(release.tag_name || "").replace(/^v/, "");
      const asset = (name) => release.assets?.find((a) => a.name === name)?.browser_download_url;
      const files = {
        win: asset(`Penny-${v}-installer-win32-x64.exe`),
        "mac-arm64": asset(`Penny-${v}-installer-darwin-arm64.tar.gz`),
        "mac-x64": asset(`Penny-${v}-installer-darwin-x64.tar.gz`),
        linux: asset(`Penny-${v}-installer-linux-x64.tar.gz`),
        checksums: asset("SHA256SUMS.txt"),
      };
      for (const el of versionLabels) if (release.tag_name) el.textContent = release.tag_name;
      for (const link of downloadFiles) {
        const href = files[link.dataset.downloadFile];
        if (href) link.href = href;
      }
    })
    .catch(() => {}); // stable fallback beats a wrong asset
}

// Site-wide accessibility controls. The menu is a non-modal dialog so visitors can
// keep their place and continue browsing while settings are applied immediately.
const a11yKey = "penny.site.a11y";
const motionKey = "penny.site.motion";
const a11yRoot = document.documentElement;
const reduceMotionQuery = matchMedia("(prefers-reduced-motion: reduce)");
const accessibilityText = he
  ? {
      open: "תפריט נגישות",
      close: "סגירת תפריט הנגישות",
      title: "התאמות נגישות",
      size: "גודל הטקסט",
      contrast: "ניגודיות",
      standard: "רגילה",
      contrastLight: "גבוהה, בהירה",
      contrastDark: "גבוהה, כהה",
      spacing: "ריווח שורות ואותיות",
      readableFont: "גופן קריא",
      links: "הדגשת קישורים",
      headings: "הדגשת כותרות",
      bigCursor: "סמן גדול",
      stopMotion: "עצירת אנימציות",
      focus: "מסגרת מיקוד בולטת",
      hideImages: "הסתרת תמונות וקישוטים",
      readingGuide: "סרגל קריאה",
      reset: "איפוס הכול",
      motionSystem: "ההפחתה פעילה לפי הגדרות המכשיר",
      top: "חזרה לראש העמוד",
    }
  : ru
    ? {
        open: "Меню доступности",
        close: "Закрыть меню доступности",
        title: "Настройки доступности",
        size: "Размер текста",
        contrast: "Контрастность",
        standard: "Стандартная",
        contrastLight: "Высокая, светлая",
        contrastDark: "Высокая, тёмная",
        spacing: "Шире интервал строк и букв",
        readableFont: "Читаемый шрифт",
        links: "Выделять ссылки",
        headings: "Выделять заголовки",
        bigCursor: "Большой курсор",
        stopMotion: "Остановить анимации",
        focus: "Заметная рамка фокуса",
        hideImages: "Скрыть изображения и декор",
        readingGuide: "Линейка для чтения",
        reset: "Сбросить всё",
        motionSystem: "Задано настройками устройства",
        top: "К началу страницы",
      }
    : {
        open: "Accessibility menu",
        close: "Close accessibility menu",
        title: "Accessibility settings",
        size: "Text size",
        contrast: "Contrast",
        standard: "Standard",
        contrastLight: "High, light",
        contrastDark: "High, dark",
        spacing: "Wider line and letter spacing",
        readableFont: "Readable font",
        links: "Highlight links",
        headings: "Highlight headings",
        bigCursor: "Big cursor",
        stopMotion: "Stop animations",
        focus: "Strong focus outline",
        hideImages: "Hide images and decoration",
        readingGuide: "Reading guide",
        reset: "Reset all",
        motionSystem: "Set by your device",
        top: "Back to top",
        down: "Continue down",
      };
const accessibilityTextFr = {
  open: "Menu d’accessibilité",
  close: "Fermer le menu d’accessibilité",
  title: "Paramètres d’accessibilité",
  size: "Taille du texte",
  contrast: "Contraste",
  standard: "Standard",
  contrastLight: "Élevé, clair",
  contrastDark: "Élevé, sombre",
  spacing: "Espacement des lignes et des lettres",
  readableFont: "Police lisible",
  links: "Souligner les liens",
  headings: "Souligner les titres",
  bigCursor: "Grand curseur",
  stopMotion: "Arrêter les animations",
  focus: "Contour de focus renforcé",
  hideImages: "Masquer les images et décorations",
  readingGuide: "Guide de lecture",
  reset: "Tout réinitialiser",
  motionSystem: "Défini par votre appareil",
  top: "Retour en haut",
  down: "Continuer vers le bas",
};
const a11yText = fr ? accessibilityTextFr : accessibilityText;
const A11Y_DEFAULT = {
  textScale: 100,
  contrast: "off",
  spacing: false,
  readableFont: false,
  links: false,
  headings: false,
  bigCursor: false,
  stopMotion: false,
  focus: false,
  hideImages: false,
  readingGuide: false,
};
const a11yToggles = [
  "spacing",
  "readableFont",
  "links",
  "headings",
  "bigCursor",
  "stopMotion",
  "focus",
  "hideImages",
  "readingGuide",
];
const textScales = [100, 115, 130, 150];
let a11y = { ...A11Y_DEFAULT };
try {
  const saved = JSON.parse(localStorage.getItem(a11yKey) || "{}");
  a11y = {
    ...A11Y_DEFAULT,
    ...saved,
    textScale: textScales.includes(saved.textScale)
      ? saved.textScale
      : textScales[Math.max(0, Math.min(3, Number(saved.size) || 0))],
    contrast:
      typeof saved.contrast === "string" ? saved.contrast : saved.contrast ? "light" : "off",
    links: saved.links ?? saved.underline ?? false,
  };
  if (localStorage.getItem(motionKey) === "off") a11y.stopMotion = true;
} catch {}
const isMotionOff = () => {
  try {
    return (
      a11y.stopMotion || localStorage.getItem(motionKey) === "off" || reduceMotionQuery.matches
    );
  } catch {
    return reduceMotionQuery.matches;
  }
};
function applyAccessibility() {
  a11yRoot.style.setProperty("--a11y-scale", String(a11y.textScale / 100));
  a11yRoot.style.fontSize = `${a11y.textScale}%`;
  for (const scale of textScales)
    a11yRoot.classList.toggle(`a11y-text-${scale}`, scale === a11y.textScale && scale !== 100);
  a11yRoot.classList.toggle("a11y-hc", a11y.contrast !== "off");
  a11yRoot.classList.toggle("a11y-hc-light", a11y.contrast === "light");
  a11yRoot.classList.toggle("a11y-hc-dark", a11y.contrast === "dark");
  for (const key of a11yToggles)
    a11yRoot.classList.toggle(
      `a11y-${{ readableFont: "font", bigCursor: "cursor", stopMotion: "no-motion", hideImages: "no-images", readingGuide: "guide" }[key] || key}`,
      Boolean(a11y[key]),
    );
  a11yRoot.classList.toggle("motion-off", isMotionOff());
  document.dispatchEvent(new Event("penny:motion-change"));
  try {
    localStorage.setItem(a11yKey, JSON.stringify(a11y));
    if (a11y.stopMotion) localStorage.setItem(motionKey, "off");
    else localStorage.removeItem(motionKey);
  } catch {}
  for (const input of panel?.querySelectorAll("[data-a11y]") || []) {
    const key = input.dataset.a11y;
    if (input.type === "checkbox") {
      input.checked = key === "stopMotion" ? isMotionOff() : Boolean(a11y[key]);
      input.disabled = key === "stopMotion" && reduceMotionQuery.matches;
      input.title = input.disabled ? a11yText.motionSystem : "";
    } else input.checked = String(input.value) === String(a11y[key]);
  }
}
const a11yButton = document.createElement("button");
a11yButton.type = "button";
a11yButton.className = "a11y-trigger";
a11yButton.setAttribute("aria-label", a11yText.open);
a11yButton.setAttribute("aria-expanded", "false");
a11yButton.setAttribute("aria-controls", "site-a11y-panel");
a11yButton.innerHTML =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="4.600" r="1.900" fill="currentColor" stroke="none"/><path d="M4.500 9c2.500.700 5 1.050 7.500 1.050S17 9.700 19.500 9M12 10.050V15m0 0-3.200 5.500M12 15l3.200 5.500"/></svg>';
const panel = document.createElement("section");
panel.id = "site-a11y-panel";
panel.className = "a11y-panel";
panel.setAttribute("role", "dialog");
panel.setAttribute("aria-labelledby", "site-a11y-title");
panel.hidden = true;
panel.innerHTML = `<div class="a11y-panel-head"><h2 id="site-a11y-title">${a11yText.title}</h2><button type="button" class="a11y-close" aria-label="${a11yText.close}">×</button></div>
  <fieldset class="a11y-group"><legend>${a11yText.size}</legend><div class="a11y-choice-row">${textScales.map((scale) => `<label><input type="radio" name="site-a11y-size" data-a11y="textScale" value="${scale}"><span>${scale}%</span></label>`).join("")}</div></fieldset>
  <fieldset class="a11y-group"><legend>${a11yText.contrast}</legend><div class="a11y-choice-row a11y-contrast-choices"><label><input type="radio" name="site-a11y-contrast" data-a11y="contrast" value="off"><span>${a11yText.standard}</span></label><label><input type="radio" name="site-a11y-contrast" data-a11y="contrast" value="light"><span>${a11yText.contrastLight}</span></label><label><input type="radio" name="site-a11y-contrast" data-a11y="contrast" value="dark"><span>${a11yText.contrastDark}</span></label></div></fieldset>
  <div class="a11y-toggle-list">${a11yToggles.map((key) => `<label class="a11y-option"><input type="checkbox" data-a11y="${key}"><span>${a11yText[key]}</span></label>`).join("")}</div><button type="button" class="a11y-reset" data-a11y-reset>${a11yText.reset}</button>`;
// The button sits in the top bar of every page, just before the language menu (assets/site-shell.css styles it there).
const navEnd = document.querySelector(".nav-end");
if (navEnd) navEnd.prepend(a11yButton);
else document.body.append(a11yButton);
document.body.append(panel);
const setA11yOpen = (open, restoreFocus = false) => {
  panel.hidden = !open;
  a11yButton.setAttribute("aria-expanded", String(open));
  a11yButton.setAttribute("aria-label", open ? a11yText.close : a11yText.open);
  if (open) panel.querySelector("button:not(:disabled)")?.focus();
  else if (restoreFocus) a11yButton.focus();
};
a11yButton.addEventListener("click", () => setA11yOpen(panel.hidden));
panel.querySelector(".a11y-close").addEventListener("click", () => setA11yOpen(false, true));
document.addEventListener("click", (event) => {
  if (!panel.hidden && !panel.contains(event.target) && !event.target.closest(".a11y-trigger"))
    setA11yOpen(false);
});
document.addEventListener("keydown", (event) => {
  if (
    event.altKey &&
    event.key.toLowerCase() === "a" &&
    !/input|textarea|select/i.test(event.target.tagName)
  ) {
    event.preventDefault();
    setA11yOpen(panel.hidden);
  } else if (event.key === "Escape" && !panel.hidden) setA11yOpen(false, true);
});
panel.querySelectorAll("[data-a11y]").forEach((input) =>
  input.addEventListener("change", () => {
    const pref = input.dataset.a11y;
    if (pref === "textScale") a11y.textScale = Number(input.value);
    else if (pref === "contrast") a11y.contrast = input.value;
    else if (input.type === "checkbox") a11y[pref] = input.checked;
    applyAccessibility();
  }),
);
panel.querySelector("[data-a11y-reset]").addEventListener("click", () => {
  a11y = { ...A11Y_DEFAULT };
  applyAccessibility();
});
const readingGuide = document.createElement("div");
readingGuide.className = "a11y-reading-guide";
readingGuide.setAttribute("aria-hidden", "true");
document.body.append(readingGuide);
document.addEventListener(
  "pointermove",
  (event) => {
    if (a11y.readingGuide) readingGuide.style.top = `${event.clientY + 14}px`;
  },
  { passive: true },
);
reduceMotionQuery.addEventListener("change", applyAccessibility);
applyAccessibility();

// A predictable way back to the top on long pages.
const backToTop = document.createElement("button");
backToTop.type = "button";
backToTop.className = "back-to-top";
backToTop.setAttribute("aria-label", a11yText.top);
backToTop.innerHTML =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>';
backToTop.hidden = true;
document.body.append(backToTop);
let scrollQueued = false;
addEventListener(
  "scroll",
  () => {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      backToTop.hidden = scrollY < 500;
      scrollQueued = false;
    });
  },
  { passive: true },
);
backToTop.hidden = scrollY < 500;
backToTop.addEventListener("click", () =>
  scrollTo({ top: 0, behavior: a11yRoot.classList.contains("motion-off") ? "auto" : "smooth" }),
);

// Reading progress along the top edge.
const progress = Object.assign(document.createElement("div"), { className: "scroll-progress" });
progress.setAttribute("aria-hidden", "true");
document.body.append(progress);
let progressQueued = false;
const paintProgress = () => {
  progressQueued = false;
  const max = document.documentElement.scrollHeight - innerHeight;
  progress.style.setProperty("--scroll", String(max > 0 ? Math.min(1, scrollY / max) : 0));
  document.documentElement.classList.toggle("has-scrolled", scrollY > 80);
};
addEventListener(
  "scroll",
  () => {
    if (progressQueued) return;
    progressQueued = true;
    requestAnimationFrame(paintProgress);
  },
  { passive: true },
);
paintProgress();

// Back to top steps aside (.float-tucked on <html>) while a link, button or field of the page is under it.
const FLOATING = ".back-to-top:not([hidden])";
// Page controls, and the device pictures (a floating button on the phone's frame read as part of it).
const UNDER =
  "main :is(a, button, summary, input, select, [tabindex], .phone, .test-tiers li, figcaption, .after), footer a";
export function floatingCollides() {
  const boxes = [...document.querySelectorAll(FLOATING)]
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width);
  if (!boxes.length) return false;
  const bar = document.querySelector(".nav")?.getBoundingClientRect().bottom ?? 0; // what scrolled under the bar is hidden
  const top = Math.min(...boxes.map((r) => r.top)) - 4;
  for (const el of document.querySelectorAll(UNDER)) {
    const c = el.getBoundingClientRect();
    if (!c.width || c.bottom < top || c.bottom <= bar) continue; // cheap reject: above the stack
    if (
      boxes.some(
        (r) =>
          c.left < r.right + 4 &&
          r.left - 4 < c.right &&
          c.top < r.bottom + 4 &&
          r.top - 4 < c.bottom,
      ) &&
      el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) !== false
    )
      return true;
  }
  return false;
}
{
  // Homepage scenes keep easing after the last scroll event, so keep checking for a moment.
  let frame = 0,
    until = 0;
  const check = (now) => {
    document.documentElement.classList.toggle("float-tucked", floatingCollides());
    frame = now < until ? requestAnimationFrame(check) : 0;
  };
  const queue = () => {
    until = performance.now() + 800;
    if (!frame) frame = requestAnimationFrame(check);
  };
  for (const ev of ["scroll", "resize"]) addEventListener(ev, queue, { passive: true });
  const watch = new MutationObserver(queue); // back to top arrives after the first screen
  watch.observe(document.body, { childList: true });
  watch.observe(backToTop, { attributes: true, attributeFilter: ["hidden"] });
  queue();
}

// FAQ search: hides questions (and whole topics) that don't contain every word typed.
const faqSearch = document.querySelector("[data-faq-search]");
faqSearch?.addEventListener("input", () => {
  const words = faqSearch.value.toLowerCase().split(/\s+/).filter(Boolean);
  let any = false;
  for (const group of document.querySelectorAll(".fq-group")) {
    let shown = 0;
    for (const item of group.querySelectorAll(".fq-item")) {
      const text = item.textContent.toLowerCase();
      const hit = words.every((w) => text.includes(w));
      item.hidden = !hit;
      if (hit) shown++;
      if (words.length && hit) item.open = true;
    }
    group.hidden = !shown;
    any ||= shown > 0;
  }
  document.querySelector("[data-faq-empty]").hidden = any;
});
