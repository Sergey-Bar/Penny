import { expect, test } from "@playwright/test";

// The empty test install would otherwise start at first-run onboarding.
test.beforeAll(async ({ playwright }) => {
  const base = `http://127.0.0.1:${process.env.PENNY_E2E_PORT ?? 3100}`;
  const api = await playwright.request.newContext({
    baseURL: base,
    extraHTTPHeaders: { origin: base },
  });
  await api.put("/api/setup/onboarding", { data: { step: "complete" } });
  await api.dispose();
});

const ROUTES = [
  "/today",
  "/inbox",
  "/calendar",
  "/budget",
  "/budget/goals",
  "/fi",
  "/insurance",
  "/settings/aggregators",
  "/settings/bank",
  "/help",
];

const ENGLISH_LEAKS = [
  /\bChoose File\b/i,
  /\bNo file chosen\b/i,
  /dd\/mm\/yyyy/i,
  /\bInbox\b/,
  /\bLean\b/,
  /\bCoast\b/,
  /\bapi_key\b/,
  /\bperiodic\b/,
  /\binsurance_end\b/,
  /\bcalendar_reminders\b/,
];

test("@p0 the Hebrew UI has no English leftovers on the ten reported screens", async ({
  page,
  context,
}) => {
  const base = `http://127.0.0.1:${process.env.PENNY_E2E_PORT ?? 3100}`;
  await context.addCookies([{ name: "NEXT_LOCALE", value: "he", url: base }]);

  for (const route of ROUTES) {
    await page.goto(route);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await expect(page.locator("html")).toHaveAttribute("lang", "he");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const text = await page.locator("body").innerText();
    for (const leak of ENGLISH_LEAKS) {
      expect(text, `${route} still shows ${leak}`).not.toMatch(leak);
    }
  }
});
