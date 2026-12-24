import { applySplit, previewSplit } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const numericList = (value: unknown): number[] =>
  Array.isArray(value)
    ? value
        .map((entry) => {
          if (typeof entry === "number") return entry;
          if (typeof entry === "string" && /^\d+$/.test(entry.trim())) return Number(entry.trim());
          return Number.NaN;
        })
        .filter((entry) => Number.isSafeInteger(entry) && entry > 0)
    : [];

export const POST = defineRoute({
  route: "v3/workspaces/split",
  method: "POST",
  roles: ["admin"],
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const raw = (body ?? {}) as {
      preview?: unknown;
      accountIds?: unknown;
      assetIds?: unknown;
      goalIds?: unknown;
      name?: unknown;
    };
    const selection = {
      accountIds: numericList(raw.accountIds),
      assetIds: numericList(raw.assetIds),
      goalIds: numericList(raw.goalIds),
    };
    if (raw.preview === true) {
      return { preview: await previewSplit(client, workspace.workspaceId, selection) };
    }
    const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 60) : "";
    if (!name) throw new ApiError("name is required", 400, "bad_request");
    if (
      selection.accountIds.length +
        (selection.assetIds?.length ?? 0) +
        (selection.goalIds?.length ?? 0) ===
      0
    )
      throw new ApiError("select at least one item", 400, "bad_request");
    return applySplit(client, workspace.workspaceId, selection, name, "owner");
  },
});
