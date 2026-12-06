import { expect, test } from "@playwright/test";

const CASES = [
  ["/settings/bank", "/settings/connections"],
  ["/settings/aggregators", "/settings/connections?tab=add"],
  ["/welcome", "/setup?step=profile"],
  ["/subscriptions", "/recurring"],
  ["/insights", "/overview?tab=ahead"],
  ["/rules", "/settings/rules"],
] as const;

test.describe("old URLs redirect", () => {
  for (const [from, to] of CASES) {
    test(`@p0 ${from} -> ${to}`, async ({ request }) => {
      const response = await request.get(from, { maxRedirects: 0 });
      expect(response.status()).toBe(307);
      expect(response.headers().location).toContain(to);
    });
  }
});
