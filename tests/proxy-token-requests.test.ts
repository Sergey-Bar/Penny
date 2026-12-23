import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { COMPANION_NATIVE_PATHS, proxy } from "@/proxy";

const send = (method: string, path: string, headers: Record<string, string> = {}) =>
  proxy(
    new NextRequest(`http://127.0.0.1:3000${path}`, {
      method,
      headers: {
        host: "127.0.0.1:3000",
        cookie: "penny_session=stolen",
        "x-workspace-id": "7",
        "x-penny-user": "1",
        ...headers,
      },
    }),
  );
const forwarded = (response: Response) =>
  (response.headers.get("x-middleware-override-headers") ?? "").split(",");
const PRIVATE = ["cookie", "x-workspace-id", "x-penny-user"];

describe("requests that carry their own token", () => {
  it.each([
    ["GET", "/api/v1/transactions", "Bearer pny_abc"],
    ["GET", "/api/v3/companion/snapshot", "Bearer pna_abc"],
    ["POST", "/api/v3/companion/pair", ""],
    ["POST", "/api/v3/companion/token", ""],
  ])("%s %s drops browser credentials before the route", (method, path, authorization) => {
    const response = send(method, path, { authorization });
    expect(response.status).toBe(200);
    expect(forwarded(response)).toContain("host");
    for (const name of PRIVATE) expect(forwarded(response)).not.toContain(name);
  });

  it("does not treat a request without the right token or method as a native one", () => {
    expect(forwarded(send("GET", "/api/v1/transactions"))).toContain("cookie");
    expect(forwarded(send("GET", "/api/v3/companion/snapshot"))).toContain("cookie");
    expect(send("DELETE", "/api/v3/companion/pair").status).toBe(403);
    expect(send("POST", "/api/v1/transactions", { authorization: "Bearer pny_abc" }).status).toBe(
      403,
    );
  });

  it("still blocks a native path that a browser sends from another site", () => {
    for (const path of COMPANION_NATIVE_PATHS)
      expect(
        send(path.endsWith("snapshot") ? "GET" : "POST", path, {
          authorization: "Bearer pna_abc",
          "sec-fetch-site": "cross-site",
        }).status,
      ).toBe(403);
  });
});
