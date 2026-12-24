import { addPipMemory, deletePipMemory, readPipMemory } from "@penny/db";
import { isPipExpiry } from "@/lib/pip-memory";
import { ApiError } from "@/server/lib/api-error";
import { safePositiveInt } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";
const KINDS = ["goal", "preference", "constraint", "decision", "life-event"];

function expiresField(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (!isPipExpiry(value)) throw new ApiError("expiresAt must be YYYY-MM-DD", 400, "bad_request");
  return value;
}

export const GET = defineRoute({
  route: "v3/pip/memory",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const rawKind = new URL(request.url).searchParams.get("kind");
    const kind = rawKind && KINDS.includes(rawKind) ? rawKind : undefined;
    return { memory: await readPipMemory(client, workspace.workspaceId, null, kind) };
  },
});

export const POST = defineRoute({
  route: "v3/pip/memory",
  method: "POST",
  idempotent: true,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    const raw = (body ?? {}) as Record<string, unknown>;
    if (typeof raw.kind !== "string" || !KINDS.includes(raw.kind))
      throw new ApiError("invalid kind", 400, "bad_request");
    if (typeof raw.key !== "string" || !raw.key.trim() || raw.key.length > 80)
      throw new ApiError("key is required", 400, "bad_request");
    if (JSON.stringify(raw.value ?? null).length > 16000)
      throw new ApiError("Memory value is too large", 400, "bad_request");
    const confidence =
      typeof raw.confidence === "number" ? Math.max(0, Math.min(1, raw.confidence)) : 1;
    return addPipMemory(client, workspace.workspaceId, {
      profileId: null,
      kind: raw.kind,
      key: raw.key.trim(),
      value: raw.value,
      source: "user",
      confidence,
      expiresAt: expiresField(raw.expiresAt),
    });
  },
});

export const DELETE = defineRoute({
  route: "v3/pip/memory",
  method: "DELETE",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const id = safePositiveInt((body as { id?: unknown } | null)?.id);
    if (id === null) throw new ApiError("id is required", 400, "bad_request");
    if (!(await deletePipMemory(client, workspace.workspaceId, null, id)))
      throw new ApiError("Memory not found", 404, "not_found");
    return { ok: true };
  },
});
