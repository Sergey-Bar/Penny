import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { proxy } from "@/proxy";

const auth = vi.hoisted(() => ({ applyV3ProxyAuth: vi.fn() }));
vi.mock("@/server/v3/auth/proxy-auth", () => ({
  applyV3ProxyAuth: auth.applyV3ProxyAuth,
}));

const req = (path: string, method = "GET", headers: Record<string, string> = {}) =>
  new NextRequest(`http://127.0.0.1:3000${path}`, {
    method,
    headers: { host: "127.0.0.1:3000", ...headers },
  });

const previous = {
  v3: process.env.PENNY_V3,
  url: process.env.PENNY_DATABASE_URL,
  appUrl: process.env.PENNY_DATABASE_APP_URL,
};

describe("proxy: v3 PostgreSQL auth mode", () => {
  beforeEach(() => {
    auth.applyV3ProxyAuth.mockReset();
    process.env.PENNY_V3 = "1";
    process.env.PENNY_DATABASE_URL = "postgres://penny:penny@127.0.0.1:5432/penny";
    delete process.env.PENNY_DATABASE_APP_URL;
  });

  afterEach(() => {
    for (const [name, value] of [
      ["PENNY_V3", previous.v3],
      ["PENNY_DATABASE_URL", previous.url],
      ["PENNY_DATABASE_APP_URL", previous.appUrl],
    ] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it("delegates non-static requests to the v3 proxy auth gate", async () => {
    auth.applyV3ProxyAuth.mockResolvedValueOnce(null);
    const res = await proxy(req("/v3"));
    expect(auth.applyV3ProxyAuth).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(200);
  });

  it("returns the auth gate response when it denies a request", async () => {
    auth.applyV3ProxyAuth.mockResolvedValueOnce(
      NextResponse.json({ error: "sign-in-required" }, { status: 401 }),
    );
    const res = await proxy(req("/api/v3/accounts"));
    expect(res.status).toBe(401);
  });

  it("skips the auth gate for static assets when only the app URL is configured", async () => {
    delete process.env.PENNY_DATABASE_URL;
    process.env.PENNY_DATABASE_APP_URL = "postgres://penny_app:penny@127.0.0.1:5432/penny";
    for (const path of ["/_next/static/chunk.js", "/favicon.ico"]) {
      const res = await proxy(req(path));
      expect(res.status, path).toBe(200);
    }
    expect(auth.applyV3ProxyAuth).not.toHaveBeenCalled();
  });

  it("keeps the v2 path when no database URL is configured", async () => {
    delete process.env.PENNY_DATABASE_URL;
    delete process.env.PENNY_DATABASE_APP_URL;
    const res = await proxy(req("/api/summary", "GET", { "sec-fetch-site": "same-origin" }));
    expect(res.status).toBe(200);
    expect(auth.applyV3ProxyAuth).not.toHaveBeenCalled();
  });
});
