import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const html = readFileSync("public/offline.html", "utf8");
const script = readFileSync("public/offline.js", "utf8");
const sw = readFileSync("public/sw.js", "utf8");

describe("offline shell under CSP", () => {
  it("keeps handlers out of the document and loads only the external script", () => {
    expect(html).not.toMatch(/\son[a-z]+\s*=/i);
    expect(html).not.toContain("<script>");
    expect(html).toContain('<script src="/offline.js" defer></script>');
    expect(html).toContain('id="retry-button"');
    expect(html).toContain('id="queue-status"');
    expect(html).toContain("prefers-color-scheme: dark");
  });

  it("localizes the page in he/en/ru with the right direction and reports queued changes", () => {
    expect(html).toContain('lang="he"');
    expect(html).toContain('dir="rtl"');
    for (const locale of ["he:", "en:", "ru:"]) expect(script).toContain(locale);
    expect(script).toContain("document.documentElement.lang = locale");
    expect(script).toContain('locale === "he" ? "rtl" : "ltr"');
    expect(script).toContain('window.indexedDB.open("penny-offline")');
    expect(script).toContain('objectStore("requests")');
    expect(script).toContain('addEventListener("click"');
    expect(script).toContain("window.location.reload()");
    expect(script).toContain("queue-status");
  });
});

describe("service worker shell rules", () => {
  it("never caches API responses and keeps navigations network-first", () => {
    expect(sw).toContain('url.pathname.startsWith("/api/")');
    expect(sw).toContain('request.mode === "navigate"');
    expect(sw).toContain("caches.match(OFFLINE_URL)");
  });

  it("prunes stale build chunks, refreshes the manifest from the network and defaults push clicks by runtime", () => {
    expect(sw).toContain('url.pathname === "/manifest.webmanifest"');
    expect(sw).toContain('url.pathname.startsWith("/_next/static/")');
    expect(sw).toContain("cache.delete(request)");
    expect(sw).toContain('v3Open ? "/v3" : "/"');
    expect(sw).toContain("self.registration.showNotification");
  });
});
