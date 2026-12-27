import { compute } from "./calc-core.js";

const form = document.querySelector("[data-site-calculator]");
if (form) {
  const id = form.dataset.siteCalculator;
  const locale = form.getAttribute("data-locale") === "he" ? "he" : "en";
  const result = document.getElementById("calc-result");
  const money = new Intl.NumberFormat(locale === "he" ? "he-IL" : "en-US", {
    style: "currency",
    currency: "ILS",
    maximumFractionDigits: 0,
  });
  const number = new Intl.NumberFormat(locale === "he" ? "he-IL" : "en-US", {
    maximumFractionDigits: 2,
  });
  const unit = (key) => {
    if (key === "months" || key.startsWith("months")) return "months";
    if (key === "years" || key.startsWith("years")) return "years";
    if (["yield", "cashOnCash", "netPct"].includes(key)) return "percent";
    if (["covered", "breakEven"].includes(key)) return "number";
    return "currency";
  };
  const value = (key, input) => {
    if (typeof input === "string") return input;
    if (input == null) return "—";
    if (key === "covered" || key === "breakEven") return (Number(input) || 0).toFixed(1);
    if (key === "months" || key.startsWith("months") || key === "years" || key.startsWith("years")) {
      const isYears = key.startsWith("years");
      if (input == null) return locale === "he" ? "יותר מ-100 שנה" : "over 100 years";
      return locale === "he"
        ? Math.ceil(input) + (isYears ? " שנים" : " חודשים")
        : Math.ceil(input) + (isYears ? " years" : " months");
    }
    if (unit(key) === "percent") return number.format(input) + "%";
    if (unit(key) === "currency") return money.format(input);
    return number.format(input);
  };
  const read = () =>
    Object.fromEntries(
      [...form.querySelectorAll("[data-site-field]")].map((input) => [
        input.name,
        Math.max(0, Number(input.value) || 0),
      ]),
    );
  const render = () => {
    const output = compute(id, read(), locale);
    const primary = output.rows[output.primary];
    const primaryEl = result?.querySelector("[data-site-primary]");
    if (primaryEl) {
      primaryEl.textContent =
        id === "leaseBuy" && primary != null
          ? money.format(Math.abs(primary))
          : value(output.primary, primary);
    }
    for (const out of result?.querySelectorAll("[data-site-out]") ?? [])
      out.textContent = value(out.dataset.siteOut, output.rows[out.dataset.siteOut]);
  };
  form.addEventListener("input", render);
  form.querySelector("[data-site-reset]")?.addEventListener("click", () => {
    for (const input of form.querySelectorAll("[data-site-field]"))
      input.value = input.defaultValue;
    render();
  });
  render();
}
