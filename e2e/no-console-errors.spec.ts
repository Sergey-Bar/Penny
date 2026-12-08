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
  "/investments",
  "/markets",
  "/benefits",
  "/settings",
  "/settings/general",
  "/settings/devices",
  "/settings/privacy",
  "/settings/appearance",
  "/settings/pip",
];

test("@p0 the main pages load without browser console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("response", (response) => {
    if (response.status() >= 400) {
      errors.push(`http ${response.status()} ${response.request().method()} ${response.url()}`);
    }
  });

  for (const route of ROUTES) {
    const before = errors.length;
    await page.goto(route);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await page.waitForLoadState("networkidle");
    expect(errors.slice(before), `${route} console errors`).toEqual([]);
  }
});
