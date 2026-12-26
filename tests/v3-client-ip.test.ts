import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { requestClientIp } from "@/server/v3/auth/client-ip";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-client-ip-"));
process.env.PENNY_DATA_DIR = dir;
const saved = {
  access: process.env.PENNY_REMOTE_ACCESS,
  host: process.env.PENNY_REMOTE_HOST,
};

afterEach(() => {
  if (saved.access === undefined) delete process.env.PENNY_REMOTE_ACCESS;
  else process.env.PENNY_REMOTE_ACCESS = saved.access;
  if (saved.host === undefined) delete process.env.PENNY_REMOTE_HOST;
  else process.env.PENNY_REMOTE_HOST = saved.host;
});

const request = (headers: Record<string, string>) =>
  new Request("http://127.0.0.1/api/v3/backup/restore", { headers });

describe("v3 client IP resolution", () => {
  it("ignores spoofed forwarding headers on direct/LAN requests", () => {
    delete process.env.PENNY_REMOTE_ACCESS;
    delete process.env.PENNY_REMOTE_HOST;
    expect(
      requestClientIp(
        request({
          "cf-connecting-ip": "203.0.113.9",
          "x-forwarded-for": "198.51.100.7",
        }),
      ),
    ).toBe("local");
  });

  it("trusts Cloudflare named/quick headers and verified Tailscale Serve markers only", () => {
    process.env.PENNY_REMOTE_ACCESS = "named";
    expect(requestClientIp(request({ "cf-connecting-ip": "203.0.113.9" }))).toBe("203.0.113.9");
    process.env.PENNY_REMOTE_ACCESS = "proxy";
    process.env.PENNY_REMOTE_HOST = "home.example.ts.net";
    expect(requestClientIp(request({ "x-forwarded-for": "198.51.100.7" }))).toBe("local");
    expect(
      requestClientIp(
        request({
          host: "home.example.ts.net",
          "x-forwarded-for": "198.51.100.7, 10.0.0.2",
          "tailscale-headers-info": "https://tailscale.com/s/serve-headers",
        }),
      ),
    ).toBe("198.51.100.7");
    expect(
      requestClientIp(
        request({
          host: "other.example.ts.net",
          "x-forwarded-for": "198.51.100.7",
          "tailscale-headers-info": "https://tailscale.com/s/serve-headers",
        }),
      ),
    ).toBe("local");
  });
});
