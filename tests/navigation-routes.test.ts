import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { ALL_NAV_PAGES, areaOf, NAVIGATION_GROUPS, navPath } from "@/lib/navigation";
import { SETTINGS_GROUPS } from "@/components/settings/settings-sidebar";

const APP = "src/app";

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return pages(path);
    if (entry !== "page.tsx") return [];
    const route = path.slice(APP.length, -"page.tsx".length).replace(/\\/g, "/").replace(/\/$/, "");
    return [route === "" ? "/" : route];
  });
}

const STATIC_PAGES = pages(APP).filter((route) => !route.includes("["));

/** Pages that are settings, redirects, deep links or utilities rather than hub rows. */
const NOT_A_HUB_ROW = [
  "/settings",
  "/settings/bank",
  "/settings/aggregators",
  "/setup",
  "/welcome",
  "/more",
  "/today",
  "/focus",
  "/household/roommates",
  "/lock",
  "/markets",
  "/profiles",
  "/accessibility",
  "/tips",
  "/discounted-home",
  "/insights",
  "/subscriptions",
  "/rules",
  "/v3",
  "/v3/money",
  "/v3/recap",
  "/v3/planned",
  "/v3/rules",
  "/v3/categories",
  "/v3/plan",
  "/v3/planning",
  "/v3/wealth",
  "/v3/obligations",
  "/v3/household",
  "/v3/household/legacy",
  "/v3/pip",
  "/v3/sync",
  "/v3/setup",
  "/v3/data",
  "/v3/audit",
  "/v3/settings",
  "/v3/settings/shared-config",
  "/v3/business",
  "/v3/tax",
  "/v3/import",
  "/v3/pair",
  "/share",
];

function reachable(route: string): boolean {
  if (route.startsWith("/settings/")) return true;
  if (NOT_A_HUB_ROW.includes(route)) return true;
  const exact = ALL_NAV_PAGES.some((page) => page.href.split("?")[0] === route);
  if (exact) return true;
  // A detail page lives under a hub row (/accounts/123, /reports/trends, /budget/goals).
  return ALL_NAV_PAGES.some((page) => {
    const href = page.href.split("?")[0];
    return href !== "/" && route.startsWith(`${href}/`);
  });
}

const hrefFile = (href: string) => {
  const path = href.split("?")[0];
  return path === "/" ? join(APP, "page.tsx") : join(APP, path.slice(1), "page.tsx");
};

describe("navigation route list", () => {
  it("has one Home and five content areas, with at most 32 rows", () => {
    expect(NAVIGATION_GROUPS.map((group) => group.key)).toEqual([
      "home",
      "money",
      "plan",
      "wealth",
      "household",
      "insights",
    ]);
    expect(NAVIGATION_GROUPS.flatMap((group) => group.items).length).toBeLessThanOrEqual(32);
    expect(new Set(NAVIGATION_GROUPS.map((group) => group.key)).size).toBe(
      NAVIGATION_GROUPS.length,
    );
    const household = NAVIGATION_GROUPS.find((group) => group.key === "household")!;
    expect(household.items.map((entry) => entry.href)).toEqual(
      expect.arrayContaining(["/household", "/insurance", "/benefits", "/groups", "/inbox"]),
    );
    const money = NAVIGATION_GROUPS.find((group) => group.key === "money")!;
    expect(money.items.map((entry) => entry.href)).toEqual(
      expect.arrayContaining(["/transactions", "/accounts", "/budget", "/recurring", "/trackers"]),
    );
    const wealth = NAVIGATION_GROUPS.find((group) => group.key === "wealth")!;
    expect(wealth.items.map((entry) => entry.href)).toEqual(
      expect.arrayContaining(["/investments", "/pension", "/loans", "/net-worth"]),
    );
  });

  it("every nav destination exists and no page is unreachable", () => {
    for (const page of ALL_NAV_PAGES) {
      expect(existsSync(hrefFile(page.href)), page.href).toBe(true);
    }
    const missing = STATIC_PAGES.filter((route) => !reachable(route));
    expect(missing).toEqual([]);
  });

  it("has one Home route, and the old Home and alias URLs redirect to their saved views and tabs", () => {
    const home = NAVIGATION_GROUPS.find((group) => group.key === "home")!;
    expect(home.items.map((entry) => entry.href)).toEqual(["/"]);
    const today = readFileSync(join(APP, "today/page.tsx"), "utf8");
    expect(today).toContain("/?view=today");
    expect(today).toContain("encodeURIComponent(tab)");
    expect(readFileSync(join(APP, "focus/page.tsx"), "utf8")).toContain('redirect("/?view=focus")');
    for (const [route, target] of [
      ["control", "/?view=today&tab=control"],
      ["recap", "/overview?tab=recap"],
      ["pivot", "/reports?tab=pivot"],
      ["calendar", "/planned?tab=calendar"],
    ] as const)
      expect(readFileSync(join(APP, `${route}/page.tsx`), "utf8")).toContain(
        `redirect("${target}")`,
      );
  });

  it("puts the generated /more index in the same graph as the palette", () => {
    expect(ALL_NAV_PAGES.some((page) => page.href === "/more")).toBe(true);
  });

  it("settings has at most five groups of five, and every row has a page", () => {
    expect(SETTINGS_GROUPS.length).toBeLessThanOrEqual(5);
    for (const group of SETTINGS_GROUPS) {
      expect(group.items.length, group.titleKey).toBeLessThanOrEqual(5);
      for (const item of group.items) {
        expect(existsSync(hrefFile(item.href)), item.href).toBe(true);
      }
    }
    const settingsPages = STATIC_PAGES.filter(
      (route) => route.startsWith("/settings/") && route !== "/settings",
    );
    const listed = new Set(SETTINGS_GROUPS.flatMap((group) => group.items.map((i) => i.href)));
    const redirects = [
      "/settings/bank",
      "/settings/aggregators",
      "/settings/language",
      "/settings/tags",
      "/settings/legacy",
      "/settings/pip",
      "/settings/telegram",
    ];
    const unlisted = settingsPages.filter(
      (route) => !listed.has(route) && !redirects.includes(route),
    );
    expect(unlisted).toEqual([]);
  });
});

describe("navigation item matching", () => {
  it("finds the area of a page, the quiet ones and the longest address included", () => {
    const at = (path: string) => {
      const found = areaOf(path);
      return found && [found.group.key, found.page.href.split("?")[0]];
    };
    expect(at("/accounts/123")).toEqual(["money", "/accounts"]);
    expect(at("/accounts/portfolios")).toEqual(["wealth", "/accounts/portfolios"]);
    expect(at("/debt")).toEqual(["wealth", "/debt"]);
    expect(at("/settings/general")?.[0]).not.toBe("money");
  });

  it("lists Money Center and user access in the tool menu and search", () => {
    expect(ALL_NAV_PAGES).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ href: "/control", group: "money", key: "moneyCenter" }),
        expect.objectContaining({ href: "/access", group: "household", key: "userAccess" }),
      ]),
    );
    expect(areaOf(navPath("/", "control"))?.page.href).toBe("/control");
    expect(areaOf("/control/tower")?.page.href).toBe("/control/tower");
  });

  it("lists every page once and keeps the tabs of an area short", () => {
    const hrefs = NAVIGATION_GROUPS.flatMap((g) => [...g.items, ...(g.extra ?? [])]).map(
      (page) => page.href,
    );
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const group of NAVIGATION_GROUPS) expect(group.items.length).toBeLessThanOrEqual(6);
  });

  it("matches its own href and children, and only the exact root for Home", () => {
    for (const group of NAVIGATION_GROUPS) {
      for (const item of group.items) {
        expect(item.match(item.href)).toBe(true);
        if (item.href !== "/") expect(item.match(`${item.href}/child`)).toBe(true);
      }
    }
    const home = NAVIGATION_GROUPS.flatMap((group) => group.items).find((i) => i.href === "/")!;
    expect(home.match("/transactions")).toBe(false);
  });
});
