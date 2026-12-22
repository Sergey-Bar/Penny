import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const offlineHtml = readFileSync("public/offline.html", "utf8");
const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:";

const COPY = {
  "he-IL": { title: "אין כרגע חיבור לשרת", retry: "לנסות שוב", dir: "rtl" },
  "en-US": { title: "There is no connection to the server", retry: "Try again", dir: "ltr" },
  "ru-RU": { title: "Нет соединения с сервером", retry: "Повторить", dir: "ltr" },
} as const;

function contrastScript() {
  const button = document.getElementById("retry-button");
  if (!button) return 0;
  const style = getComputedStyle(button);
  const parse = (value: string) => {
    const match = value.match(/rgba?\(([^)]+)\)/);
    if (!match) return [0, 0, 0];
    return match[1]
      .split(",")
      .slice(0, 3)
      .map((part) => Number(part.trim()) / 255);
  };
  const lum = (rgb: number[]) =>
    rgb
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((acc, c, index) => acc + c * [0.2126, 0.7152, 0.0722][index], 0);
  const a = lum(parse(style.color));
  const b = lum(parse(style.backgroundColor));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

for (const [locale, copy] of Object.entries(COPY)) {
  test(`offline shell works under CSP with retry in ${locale}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      locale,
      colorScheme: locale === "ru-RU" ? "dark" : "light",
      baseURL,
    });
    const page = await context.newPage();
    let documentRequests = 0;
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/offline.html", async (route) => {
      documentRequests += 1;
      await route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        headers: { "content-security-policy": CSP },
        body: offlineHtml,
      });
    });

    await page.goto("/offline.html");
    await expect(page.locator("html")).toHaveAttribute("lang", locale.slice(0, 2));
    await expect(page.locator("html")).toHaveAttribute("dir", copy.dir);
    await expect(page.locator("#offline-title")).toHaveText(copy.title);
    await expect(page.locator("#retry-button")).toHaveText(copy.retry);
    expect(errors, "no CSP violations or script errors").toEqual([]);

    const ratio = await page.evaluate(contrastScript);
    expect(ratio, "retry button contrast").toBeGreaterThanOrEqual(4.5);

    // Queue two pending changes and one failure in the app's IndexedDB store, then reload.
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open("penny-offline", 1);
          open.onupgradeneeded = () => {
            if (!open.result.objectStoreNames.contains("requests")) {
              open.result.createObjectStore("requests", { keyPath: "id" });
            }
          };
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction("requests", "readwrite");
            const store = tx.objectStore("requests");
            store.put({ id: 1, state: "pending" });
            store.put({ id: 2, state: "pending" });
            store.put({ id: 3, state: "failed" });
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        }),
    );

    const beforeReload = documentRequests;
    await page.reload();
    await expect(page.locator("#queue-status")).toHaveAttribute("data-state", "failed");
    await expect(page.locator("#queue-status")).toContainText("2");
    await expect(page.locator("#queue-status")).toContainText("1");

    // Retry reloads the page under the same CSP without inline handlers.
    const beforeRetry = documentRequests;
    await page.locator("#retry-button").click();
    await expect.poll(() => documentRequests).toBeGreaterThan(beforeRetry);
    expect(documentRequests).toBeGreaterThanOrEqual(beforeReload + 2);
    expect(errors, "no CSP violations after retry").toEqual([]);
    await context.close();
  });
}
