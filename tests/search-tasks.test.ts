import { describe, expect, it } from "vitest";
import { matchesSearch } from "@/lib/search";

/** The ten tasks from the v2 UX contract, with the page each one should land on. */
const PAGES = [
  { href: "/settings/currencies", fields: ["Currencies", "rates and the base currency", "מטבעות"] },
  {
    href: "/settings/connections",
    fields: ["Connections", "connect a bank or card", "חיבורים בנק"],
  },
  { href: "/settings/privacy", fields: ["Privacy", "app lock and PIN", "פרטיות נעילה"] },
  { href: "/settings/data", fields: ["Data and backup", "backup, restore, wipe", "גיבוי"] },
  { href: "/settings/ai", fields: ["AI and Pip", "provider, Claude, OpenAI, Ollama", "בינה"] },
  {
    href: "/settings/connections?tab=import",
    fields: ["Import", "file, CSV, XLSX, PDF statement", "ייבוא"],
  },
  { href: "/settings/household", fields: ["Household", "members and roles", "משק בית"] },
  {
    href: "/investments",
    fields: ["Investments", "portfolio, pension funds, study funds", "פנסיה"],
  },
  { href: "/recurring", fields: ["Recurring", "subscriptions and standing orders", "מנויים"] },
  { href: "/transactions", fields: ["Transactions", "search and categorize", "תנועות"] },
];

function find(query: string): string | null {
  return PAGES.find((page) => matchesSearch(query, page.fields))?.href ?? null;
}

describe("ten core search tasks", () => {
  it.each([
    ["change currency", "/settings/currencies"],
    ["connect bank", "/settings/connections"],
    ["turn on app lock", "/settings/privacy"],
    ["backup", "/settings/data"],
    ["AI provider", "/settings/ai"],
    ["import file", "/settings/connections?tab=import"],
    ["household", "/settings/household"],
    ["pension", "/investments"],
    ["subscriptions", "/recurring"],
    ["transactions", "/transactions"],
  ])("%s finds %s", (query, href) => {
    expect(find(query)).toBe(href);
  });

  it("matches Hebrew without vowels", () => {
    expect(find("גיבוי")).toBe("/settings/data");
    expect(find("מטבעות")).toBe("/settings/currencies");
  });
});
