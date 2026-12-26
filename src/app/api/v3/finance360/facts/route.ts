import { z } from "zod";
import { deleteMemberFact, listMemberFacts } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { decodeFactValue, saveMemberFact } from "@/server/v3/finance360/service";
import { numericId, rethrowDomain } from "@/server/v3/finance360/http";
import { isSensitiveFactKey } from "@penny/core/finance360";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  memberId: z.string().regex(/^\d+$/).optional(),
});

export const GET = defineRoute({
  route: "v3/finance360/facts",
  method: "GET",
  query: querySchema,
  handler: async ({ client, workspace, query }) => {
    const memberId =
      query.memberId === undefined ? undefined : numericId(query.memberId, "memberId");
    const rows = await listMemberFacts(client, workspace.workspaceId, memberId);
    return {
      facts: rows.map((row) => ({
        memberId: row.memberId,
        key: row.factKey,
        value: isSensitiveFactKey(row.factKey) ? null : decodeFactValue(row),
        valueType: row.valueType,
        sensitive: row.sensitive,
        source: row.source,
        confidence: row.confidence,
        updatedAt: row.updatedAt,
      })),
    };
  },
});

const putSchema = z.object({
  memberId: z.number().int().positive(),
  key: z.string().trim().min(1).max(80),
  value: z.unknown(),
  source: z.string().trim().max(40).optional(),
  confidence: z.number().min(0).max(1).optional(),
  sensitive: z.boolean().optional(),
});

export const PUT = defineRoute({
  route: "v3/finance360/facts",
  method: "PUT",
  roles: ["admin", "editor"],
  body: putSchema,
  handler: async ({ client, workspace, body }) => {
    try {
      const stored = await saveMemberFact(client, workspace.workspaceId, {
        memberId: body.memberId,
        key: body.key,
        value: body.value,
        source: body.source,
        confidence: body.confidence,
        sensitive: body.sensitive,
      });
      return {
        memberId: stored.memberId,
        key: stored.factKey,
        value: stored.sensitive ? null : stored.value,
        valueType: stored.valueType,
        sensitive: stored.sensitive,
        source: stored.source,
        confidence: stored.confidence,
        updatedAt: stored.updatedAt,
      };
    } catch (error) {
      return rethrowDomain(error);
    }
  },
});

const deleteQuerySchema = z.object({
  memberId: z.string().regex(/^\d+$/),
  key: z.string().trim().min(1).max(80),
});

export const DELETE = defineRoute({
  route: "v3/finance360/facts",
  method: "DELETE",
  roles: ["admin", "editor"],
  query: deleteQuerySchema,
  handler: async ({ client, workspace, query }) => {
    const memberId = numericId(query.memberId, "memberId");
    const removed = await deleteMemberFact(client, workspace.workspaceId, memberId, query.key);
    if (!removed) throw new ApiError("Fact not found", 404, "not-found");
    return { deleted: true };
  },
});
