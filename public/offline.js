// Localizes the offline shell and reports queued mutations from the same IndexedDB store the
// offline queue uses ("penny-offline" / "requests"). No network calls, no financial data.
(function () {
  var COPY = {
    he: {
      title: "אין כרגע חיבור לשרת",
      body: "הנתונים שלך בטוחים. בדקו את החיבור ונסו שוב.",
      retry: "לנסות שוב",
      queued: "{n} שינויים ממתינים לסנכרון. הם יישלחו אוטומטית כשהחיבור יחזור.",
      failed: "{n} שינויים לא נשמרו. פתחו את האפליקציה מחוברים כדי לנסות שוב.",
      queuedAndFailed: "{pending} ממתינים ו-{failed} נכשלו. הם יופיעו שוב כשהחיבור יחזור.",
    },
    en: {
      title: "There is no connection to the server",
      body: "Your data is safe. Check the connection and try again.",
      retry: "Try again",
      queued: "{n} changes are waiting to sync. They will be sent automatically when the connection returns.",
      failed: "{n} changes were not saved. Open the app while online to try again.",
      queuedAndFailed: "{pending} pending and {failed} failed. They stay visible when the connection returns.",
    },
    ru: {
      title: "Нет соединения с сервером",
      body: "Ваши данные в безопасности. Проверьте соединение и повторите.",
      retry: "Повторить",
      queued: "{n} изменений ожидают синхронизации. Они отправятся автоматически, когда связь вернётся.",
      failed: "{n} изменений не сохранено. Откройте приложение с интернетом, чтобы повторить.",
      queuedAndFailed: "{pending} ожидают, {failed} с ошибкой. Они останутся видны при восстановлении связи.",
    },
  };

  function pickLocale() {
    var raw = String(navigator.language || "").toLowerCase();
    if (raw.indexOf("he") === 0 || raw.indexOf("iw") === 0) return "he";
    if (raw.indexOf("ru") === 0) return "ru";
    return "en";
  }

  function applyLocale() {
    var locale = pickLocale();
    var copy = COPY[locale];
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "he" ? "rtl" : "ltr";
    var title = document.getElementById("offline-title");
    var body = document.getElementById("offline-body");
    var retry = document.getElementById("retry-button");
    if (title) title.textContent = copy.title;
    if (body) body.textContent = copy.body;
    if (retry) retry.textContent = copy.retry;
    return copy;
  }

  function readQueue() {
    return new Promise(function (resolve) {
      if (!("indexedDB" in window)) return resolve({ pending: 0, failed: 0 });
      var request;
      try {
        request = window.indexedDB.open("penny-offline");
      } catch {
        return resolve({ pending: 0, failed: 0 });
      }
      request.onerror = function () {
        resolve({ pending: 0, failed: 0 });
      };
      request.onupgradeneeded = function () {
        // Do not create the store from the offline page; the app owns the schema.
        try {
          request.transaction.abort();
        } catch {}
      };
      request.onsuccess = function () {
        var db = request.result;
        if (!db.objectStoreNames.contains("requests")) {
          db.close();
          return resolve({ pending: 0, failed: 0 });
        }
        try {
          var tx = db.transaction("requests", "readonly");
          var all = tx.objectStore("requests").getAll();
          all.onsuccess = function () {
            var rows = Array.isArray(all.result) ? all.result : [];
            db.close();
            resolve({
              pending: rows.filter(function (row) {
                return row && row.state !== "failed";
              }).length,
              failed: rows.filter(function (row) {
                return row && row.state === "failed";
              }).length,
            });
          };
          all.onerror = function () {
            db.close();
            resolve({ pending: 0, failed: 0 });
          };
        } catch {
          db.close();
          resolve({ pending: 0, failed: 0 });
        }
      };
    });
  }

  function renderQueue(copy, counts) {
    var node = document.getElementById("queue-status");
    if (!node) return;
    if (!counts.pending && !counts.failed) {
      node.setAttribute("data-state", "none");
      node.textContent = "";
      return;
    }
    node.setAttribute("data-state", counts.failed ? "failed" : "pending");
    var text;
    if (counts.pending && counts.failed) {
      text = copy.queuedAndFailed
        .replace("{pending}", String(counts.pending))
        .replace("{failed}", String(counts.failed));
    } else if (counts.failed) {
      text = copy.failed.replace("{n}", String(counts.failed));
    } else {
      text = copy.queued.replace("{n}", String(counts.pending));
    }
    node.textContent = text;
  }

  document.addEventListener("DOMContentLoaded", function () {
    var copy = applyLocale();
    var retry = document.getElementById("retry-button");
    if (retry) retry.addEventListener("click", function () {
      window.location.reload();
    });
    readQueue().then(function (counts) {
      renderQueue(copy, counts);
    });
  });
})();
