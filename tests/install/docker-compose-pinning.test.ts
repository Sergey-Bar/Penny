import { describe, expect, it } from "vitest";
import fs from "node:fs";

const compose = fs.readFileSync("docker-compose.yml", "utf8");

describe("docker compose images", () => {
  it("pins cloudflared to a release digest instead of a floating tag", () => {
    const image = compose.match(/image:\s*(cloudflare\/cloudflared[^\s]*)/)?.[1] ?? "";
    expect(image).toMatch(/@sha256:[a-f0-9]{64}$/);
    expect(image).not.toMatch(/:latest(?:@|$)/);
  });

  it("still publishes the app on loopback only", () => {
    expect(compose).toContain('"127.0.0.1:41234:41234"');
  });
});
