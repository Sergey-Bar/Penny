// Language: Auto, Hebrew, English or Russian. Runs in <head>, before paint. A saved pick wins; on Auto, a visitor
// whose browser isn't set to this page's language is sent to the same page in the matching language. site.js wires the
// control. Hebrew sits at the root, English under en/, Russian under ru/, with the same file names.
(function () {
  var here = document.documentElement.lang;
  var pick = null;
  try {
    pick = localStorage.getItem("penny.site.lang");
  } catch (_e) {
    /* storage blocked: fall through to Auto */
  }
  if (pick !== "he" && pick !== "en" && pick !== "ru") {
    if (/bot|crawl|spider|lighthouse|preview/i.test(navigator.userAgent)) return; // crawlers index each language as served
    if (here !== "he") return; // Auto only offers a translation to visitors who land on the Hebrew default; a shared link is never bounced
    // Russian is published for the trust pages only, so Auto never sends a visitor to /ru/ until the whole site exists there.
    // An explicit Russian choice is still honoured above.
    var langs = navigator.languages || [navigator.language || ""];
    pick = langs.some(function (l) {
      return /^(he|iw)\b/i.test(l);
    })
      ? "he"
      : "en";
  }
  if (pick === here) return;
  var prefix = pick === "he" ? "" : pick + "/";
  var file = location.pathname.split("/").pop() || "index.html";
  var base = here === "he" ? "" : "../";
  location.replace(base + prefix + file + location.search + location.hash);
})();
