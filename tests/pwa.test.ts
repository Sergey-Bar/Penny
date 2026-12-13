import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const manifestSource = readFileSync("src/app/manifest.ts", "utf8");
const sw = readFileSync("public/sw.js", "utf8");
const layout = readFileSync("src/app/layout.tsx", "utf8");

describe("PWA install and offline shell (E9)", () => {
  it("declares a standalone, scoped manifest with icons and shortcuts", () => {
    expect(manifestSource).toContain('display: "standalone"');
    expect(manifestSource).toMatch(/start_url: startUrl/);
    expect(manifestSource).toContain('"/v3"');
    expect(manifestSource).toContain('scope: "/"');
    expect(manifestSource).toContain("icon-192.png");
    expect(manifestSource).toContain("icon-maskable-512.png");
    expect(manifestSource).toContain("/transactions");
    expect(manifestSource).toContain("/budget");
    expect(manifestSource).toContain("prefer_related_applications: false");
  });

  it("registers the service worker and keeps financial data out of the cache", () => {
    expect(layout).toContain("<ServiceWorkerRegister />");
    expect(sw).toContain("penny-v3");
    expect(sw).toContain("/offline.html");
    expect(sw).toContain("skipWaiting");
    expect(sw).toContain("clients.claim");
    expect(sw).toContain("fetch");
    expect(sw).not.toContain('caches.match("/api');
  });
});
