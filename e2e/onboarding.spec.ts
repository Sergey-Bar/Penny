import { expect, test } from "@playwright/test";
import { resetHousehold } from "./fixtures/reset";

// P0 first-run flow: a new install must land in onboarding, resume the saved step, and then leave
// onboarding for good unless the user explicitly reopens it with ?force=1.
test.describe("first-run onboarding", () => {
  test.beforeEach(async ({ page, request, baseURL }) => {
    const headers = { origin: baseURL! };
    await page.context().addCookies([{ name: "NEXT_LOCALE", value: "en", url: baseURL! }]);
    await resetHousehold(request, baseURL!);
    const response = await request.put("/api/setup/onboarding", {
      headers,
      data: { step: "welcome" },
    });
    expect(response.ok()).toBe(true);
  });

  test("@p0 a new install starts onboarding and can move forward and back", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/setup$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Hi! Let's sort out your money together",
    );

    await page.getByRole("button", { name: /Let's start/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Who are you?");

    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Hi! Let's sort out your money together",
    );
  });

  test("@p0 home sends an unfinished install back to the saved step", async ({
    page,
    request,
    baseURL,
  }) => {
    const headers = { origin: baseURL! };
    const saved = await request.put("/api/setup/onboarding", {
      headers,
      data: { step: "target" },
    });
    expect(saved.ok()).toBe(true);

    await page.goto("/");
    await expect(page).toHaveURL(/\/setup$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Set a monthly spending target",
    );
  });

  test("@p0 connects a bank and shows it as an account", async ({ page, request, baseURL }) => {
    const headers = { origin: baseURL! };
    const savedStep = await request.put("/api/setup/onboarding", {
      headers,
      data: { step: "connect" },
    });
    expect(savedStep.ok()).toBe(true);

    await page.goto("/setup");
    await expect(page).toHaveURL(/\/setup$/);
    await page.getByRole("button", { name: /Connect a bank or card automatically/ }).click();
    await page.getByRole("button", { name: /Wise/ }).first().click();

    await page.getByLabel("Account label").fill("QA bank");
    await page.getByLabel("API token").fill("qa-read-only-token");
    await page.getByRole("button", { name: "Save and continue" }).click();

    await expect(page.getByRole("heading", { level: 1 })).toContainText(/One account ready/);

    const integrationsResponse = await request.get("/api/integrations", { headers });
    expect(integrationsResponse.ok()).toBe(true);
    const integrations = (await integrationsResponse.json()) as {
      id: number;
      provider: string;
      label: string;
    }[];
    const connected = integrations.find((item) => item.provider === "wise");
    expect(connected?.label).toBe("QA bank");
    if (connected) await request.delete(`/api/integrations/${connected.id}`, { headers });
  });

  test("@p0 completing onboarding is permanent unless forced", async ({
    page,
    request,
    baseURL,
  }) => {
    const headers = { origin: baseURL! };
    const complete = await request.put("/api/setup/onboarding", {
      headers,
      data: { step: "complete" },
    });
    expect(complete.ok()).toBe(true);

    await page.goto("/setup");
    await expect(page).not.toHaveURL(/\/setup$/);
    await page.getByRole("heading", { level: 1 }).waitFor();

    await page.goto("/setup?force=1");
    await expect(page).toHaveURL(/\/setup\?force=1$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Hi! Let's sort out your money together",
    );
  });
});
