import { describe, expect, it } from "vitest";
import { handle } from "@/server/lib/api-error";

// L5 resilience: database and lock failures are expected, not bugs. They must reach the client
// as a coded answer, never as a stack trace or a generic 500 that hides a full disk or a lock.
function routeThatThrows(error: unknown) {
  return handle("resilience-test", (_request: Request) => {
    throw error;
  });
}

const request = () => new Request("http://127.0.0.1/api/resilience", { method: "GET" });

async function answer(error: unknown) {
  const res = await routeThatThrows(error)(request());
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

function coded(code: string) {
  return Object.assign(new Error("database failure"), { code });
}

describe("database failures reach the client with a code", () => {
  it("maps a transient PostgreSQL conflict to 503 db_busy", async () => {
    for (const code of ["40P01", "40001", "55P03"]) {
      expect(await answer(coded(code))).toMatchObject({
        status: 503,
        body: { code: "db_busy", requestId: expect.any(String) },
      });
    }
  });

  it("maps a full disk to 507 disk_full", async () => {
    expect(await answer(coded("53100"))).toMatchObject({
      status: 507,
      body: { code: "disk_full" },
    });
  });

  it("maps unavailable connections and timeouts to 503", async () => {
    expect(await answer(coded("08006"))).toMatchObject({
      status: 503,
      body: { code: "db_unavailable" },
    });
    expect(await answer(coded("57014"))).toMatchObject({
      status: 503,
      body: { code: "db_timeout" },
    });
  });

  it("does not map retired local database codes", async () => {
    expect((await answer(coded("SQLITE_BUSY"))).status).toBe(500);
  });

  it("never leaks an internal message for an unknown bug", async () => {
    const { status, body } = await answer(new TypeError("secret internal detail"));
    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toContain("secret internal detail");
    expect(body.error).toBe("Unable to complete the request");
  });

  it("turns a locked app into the same 401 shape the proxy uses", async () => {
    const locked = Object.assign(new Error("locked"), { name: "AppLockedError" });
    expect(await answer(locked)).toMatchObject({
      status: 401,
      body: { code: "locked" },
    });
  });

  it("keeps a deliberate ApiError status and message", async () => {
    const { ApiError } = await import("@/server/lib/api-error");
    expect(await answer(new ApiError("Budget not found", 404, "not_found"))).toMatchObject({
      status: 404,
      body: { error: "Budget not found", code: "not_found" },
    });
  });
});
