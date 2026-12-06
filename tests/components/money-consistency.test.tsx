import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Money } from "@/components/ui/money";

const cases = [
  { name: "negative", value: -1234.56 },
  { name: "foreign", value: 1234.5, currency: "USD" },
  { name: "zero", value: 0 },
  { name: "large", value: 1_234_567 },
  { name: "privacy", value: 987_654, privacy: true },
] as const;

function page(locale: string) {
  return (
    <div>
      {["budget", "accounts", "investments"].map((name) => (
        <section key={name} data-page={name}>
          {cases.map((item) => (
            <Money
              key={item.name}
              value={item.value}
              currency={"currency" in item ? item.currency : "ILS"}
              locale={locale}
              privacy={"privacy" in item ? item.privacy : false}
            />
          ))}
        </section>
      ))}
    </div>
  );
}

function pagesOf(locale: string): string[][] {
  const { container } = render(page(locale));
  return [...container.querySelectorAll<HTMLElement>("[data-page]")].map((section) =>
    cases.map((_item, index) => section.children[index]?.textContent ?? ""),
  );
}

describe("Money consistency", () => {
  it("renders the same five amounts on budget, accounts and investments in Hebrew", () => {
    const [budget, accounts, investments] = pagesOf("he");
    expect(accounts).toEqual(budget);
    expect(investments).toEqual(budget);
    expect(budget).toHaveLength(5);
    expect(budget.every((value) => value.length > 0)).toBe(true);
  });

  it("renders the same five amounts on budget, accounts and investments in English", () => {
    const [budget, accounts, investments] = pagesOf("en");
    expect(accounts).toEqual(budget);
    expect(investments).toEqual(budget);
    expect(budget).toHaveLength(5);
  });

  it("shows ILS values identically in both locales", () => {
    const he = pagesOf("he")[0];
    const en = pagesOf("en")[0];
    for (const index of [0, 2, 3, 4]) expect(en[index]).toBe(he[index]);
  });

  it("never shows the hidden amount", () => {
    const hidden = pagesOf("he")[0][4];
    expect(hidden).toContain("•••");
    expect(hidden).not.toContain("987");
  });
});
