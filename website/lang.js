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
    // The whole site is published in /ru/ now, so Auto may choose Russian.
    var langs = navigator.languages || [navigator.language || ""];
    pick = langs.some(function (l) {
      return /^ru\b/i.test(l);
    })
      ? "ru"
      : langs.some(function (l) {
            return /^(he|iw)\b/i.test(l);
          })
        ? "he"
        : "en";
  }
  if (pick === here) return;
  var prefix = pick === "he" ? "" : pick + "/";
  // Keep the full path (including calculators/<slug>.html), not just the file name.
  var path = location.pathname;
  var at = path.indexOf("/Penny/");
  var root = at >= 0 ? "/Penny/" : "/";
  var rel = at >= 0 ? path.slice(at + 7) : path.slice(1);
  rel = rel.replace(/^(?:en|ru)\//, "");
  location.replace(root + prefix + rel + location.search + location.hash);
})();
