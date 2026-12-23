(function () {
  var modules = Object.create(null),
    cache = Object.create(null);
  window.define = function (name, deps, factory) {
    modules[name] = { deps: deps, factory: factory };
  };
  function req(name) {
    if (cache[name]) return cache[name].exports;
    var m = modules[name];
    if (!m) throw new Error("module " + name);
    var exp = {};
    cache[name] = { exports: exp };
    var args = m.deps.map(function (d) {
      return d === "require" ? req : d === "exports" ? exp : req(d);
    });
    m.factory.apply(null, args);
    return exp;
  }
  function load(src, done) {
    var s = document.createElement("script");
    s.src = src;
    s.onload = done;
    s.onerror = done;
    document.head.appendChild(s);
  }
  function format(value, unit, locale) {
    if (typeof value === "string") return value;
    if (value == null) return "—";
    var tag = locale === "he" ? "he-IL" : locale === "ru" ? "ru-RU" : "en-US";
    if (unit === "currency")
      return new Intl.NumberFormat(tag, {
        style: "currency",
        currency: "ILS",
        maximumFractionDigits: 0,
      }).format(value);
    if (unit === "percent") return new Intl.NumberFormat(tag).format(value) + "%";
    if (unit === "months")
      return (
        new Intl.NumberFormat(tag).format(value) +
        " " +
        (locale === "he" ? "חודשים" : locale === "ru" ? "мес." : "months")
      );
    if (unit === "years")
      return (
        new Intl.NumberFormat(tag).format(value) +
        " " +
        (locale === "he" ? "שנים" : locale === "ru" ? "лет" : "years")
      );
    return new Intl.NumberFormat(tag, { maximumFractionDigits: 2 }).format(value);
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function label(def, key, locale) {
    var e = def.labels[key];
    if (!e) return key;
    return locale === "he" ? e.he : e.en;
  }
  function render(def, out, locale) {
    var box = document.getElementById("calc-result");
    if (!box) return;
    // The generated page is already localized; keep its labels when the live result replaces the markup.
    var existing = {},
      old = box.querySelectorAll("[data-site-out]");
    for (var i = 0; i < old.length; i++) {
      var dd = old[i],
        row = dd.closest(".calc-row"),
        dt = row && row.querySelector("dt");
      if (dt) existing[dd.getAttribute("data-site-out")] = dt.textContent;
    }
    var primarySpan = box.querySelector(".calc-primary span");
    var primaryLabel = esc(
      primarySpan ? primarySpan.textContent : label(def, out.primary.key, locale),
    );
    var rows = out.rows
      .map(function (row) {
        var text = esc(existing[row.key] || label(def, row.key, locale));
        return (
          '<div class="calc-row"><dt>' +
          text +
          '</dt><dd data-site-out="' +
          esc(row.key) +
          '">' +
          esc(format(row.value, row.unit, locale)) +
          "</dd></div>"
        );
      })
      .join("");
    box.innerHTML =
      '<p class="calc-primary"><span>' +
      primaryLabel +
      "</span><strong>" +
      esc(format(out.primary.value, out.primary.unit, locale)) +
      '</strong></p><dl class="calc-rows">' +
      rows +
      "</dl>";
  }
  function run() {
    var form = document.querySelector("[data-calculator]");
    if (!form) return;
    var attr = form.getAttribute("data-locale");
    var locale = attr === "he" ? "he" : attr === "ru" ? "ru" : "en";
    var def = req("src/lib/calculators/public").getCalculator(form.getAttribute("data-calculator"));
    if (!def) return;
    function inputs() {
      var out = {};
      for (var i = 0; i < def.fields.length; i++) {
        var f = def.fields[i];
        var el = form.querySelector("[name='" + f.id + "']");
        var v = el ? Number(el.value) : f.defaultValue;
        if (!Number.isFinite(v)) v = f.defaultValue;
        if (typeof f.min === "number") v = Math.max(f.min, v);
        if (typeof f.max === "number") v = Math.min(f.max, v);
        out[f.id] = v;
      }
      return out;
    }
    function update() {
      render(def, def.compute(inputs()), locale);
    }
    form.addEventListener("input", update);
    var reset = document.querySelector("[data-calc-reset]");
    if (reset)
      reset.addEventListener("click", function () {
        for (var i = 0; i < def.fields.length; i++) {
          var f = def.fields[i];
          var el = form.querySelector("[name='" + f.id + "']");
          if (el) el.value = String(f.defaultValue);
        }
        update();
      });
    update();
  }
  load(document.currentScript.src.replace(/calc\.js.*$/, "core.js"), function () {
    try {
      run();
    } catch (e) {
      if (window.console) console.warn("calculator unavailable", e);
    }
  });
})();
