import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// A direct LAN request can forge X-Forwarded-Proto. It must never make the unlock endpoint look
// like a TLS hop and accept the passphrase over plain HTTP.
beforeAll(() => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-unlock-trust-"));
});

describe("unlock address trust", () => {
  it("refuses a forged https header from a LAN address", async () => {
    const { enableLock } = await import("@/server/lib/app-lock");
    await enableLock("12345678", 15);
    const { POST } = await import("@/app/api/lock/unlock/route");

    const refused = await POST(
      new Request("http://192.168.1.50:41234/api/lock/unlock", {
        method: "POST",
        headers: {
          host: "192.168.1.50:41234",
          "x-forwarded-proto": "https",
          "content-type": "application/json",
        },
        body: JSON.stringify({ secret: "12345678" }),
      }),
    );
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ error: "insecure_unlock" });

    // Next 16 builds request.url from X-Forwarded-Proto, so the forged header also changes the URL
    // scheme. That must still not count as TLS.
    const forgedUrl = await POST(
      new Request("https://192.168.1.50:41234/api/lock/unlock", {
        method: "POST",
        headers: {
          host: "192.168.1.50:41234",
          "x-forwarded-proto": "https",
          "content-type": "application/json",
        },
        body: JSON.stringify({ secret: "12345678" }),
      }),
    );
    expect(forgedUrl.status).toBe(403);
    expect(await forgedUrl.json()).toMatchObject({ error: "insecure_unlock" });

    const loopback = await POST(
      new Request("http://127.0.0.1:3000/api/lock/unlock", {
        method: "POST",
        headers: {
          host: "127.0.0.1:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify({ secret: "12345678" }),
      }),
    );
    expect(loopback.status).toBe(200);
  });
});
