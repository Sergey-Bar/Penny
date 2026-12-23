import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  preview: vi.fn(),
  apply: vi.fn(),
}));

vi.mock("@penny/db", () => ({
  previewSharedConfigImport: db.preview,
  applySharedConfigImport: db.apply,
}));

import { ApiError } from "@/server/lib/api-error";
import { runSharedConfigImport } from "@/server/v3/shared-config";

class ValidationFailure extends Error {
  readonly status = 400;
}

describe("shared-config HTTP helper", () => {
  beforeEach(() => {
    db.preview.mockReset();
    db.apply.mockReset();
  });

  it("forwards preview and apply arguments and returns their results", async () => {
    const snapshot = { format: "penny-shared-config" };
    db.preview.mockResolvedValue({ totals: { add: 1 } });
    db.apply.mockResolvedValue({ applied: { categoriesAdded: 1 } });

    await expect(
      runSharedConfigImport("preview", {} as never, "7", { snapshot, mode: "prefer-import" }),
    ).resolves.toEqual({ totals: { add: 1 } });
    expect(db.preview).toHaveBeenCalledWith({}, "7", snapshot, "prefer-import");

    await expect(
      runSharedConfigImport("apply", {} as never, "7", { snapshot, mode: "add-only" }, "owner"),
    ).resolves.toEqual({ applied: { categoriesAdded: 1 } });
    expect(db.apply).toHaveBeenCalledWith({}, "7", snapshot, "add-only", "owner");
  });

  it("maps snapshot validation errors to 400 ApiError and rethrows others", async () => {
    db.preview.mockRejectedValue(new ValidationFailure("checksum does not match its payload"));
    await expect(
      runSharedConfigImport("preview", {} as never, "1", {
        snapshot: null,
        mode: "add-only",
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: "bad_request",
      message: "checksum does not match its payload",
    });

    const failure = new Error("database down");
    const serverFailure = Object.assign(new Error("database down"), { status: 503 });
    db.apply.mockRejectedValueOnce(failure);
    await expect(
      runSharedConfigImport("apply", {} as never, "1", { snapshot: null, mode: "add-only" }),
    ).rejects.toBe(failure);
    db.apply.mockRejectedValueOnce(serverFailure);
    await expect(
      runSharedConfigImport("apply", {} as never, "1", { snapshot: null, mode: "add-only" }),
    ).rejects.toBe(serverFailure);
    expect(new ApiError("x", 400, "bad_request")).toBeInstanceOf(ApiError);
  });
});
