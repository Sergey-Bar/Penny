import { z } from "zod";
import { listEntitlements } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";
import { evaluateWorkspaceRights } from "@/server/v3/finance360/service";
import { numericId } from "@/server/v3/finance360/http";
import { RIGHTS_MANIFEST, validateRightsManifest } from "@penny/core/finance360";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  memberId: z.string().regex(/^\d+$/).optional(),
  refresh: z.enum(["0", "1"]).optional(),
});

export const GET = defineRoute({
  route: "v3/finance360/rights",
  method: "GET",
  query: querySchema,
  // Refreshing recomputes and replaces the stored rows, so it can write.
  readOnly: false,
  handler: async ({ client, workspace, query }) => {
    const memberId =
      query.memberId === undefined ? undefined : numericId(query.memberId, "memberId");
    if (query.refresh === "1") {
      const summaries = await evaluateWorkspaceRights(client, workspace.workspaceId, {
        memberId,
        persist: true,
      });
      return {
        members: summaries,
        manifest: { rows: RIGHTS_MANIFEST.length, problems: validateRightsManifest() },
      };
    }
    const stored = await listEntitlements(client, workspace.workspaceId, memberId);
    if (stored.length > 0) {
      return {
        members: stored,
        manifest: { rows: RIGHTS_MANIFEST.length, problems: validateRightsManifest() },
      };
    }
    // Nothing stored yet: evaluate in memory without writing so a viewer GET stays read-only.
    const summaries = await evaluateWorkspaceRights(client, workspace.workspaceId, {
      memberId,
      persist: false,
    });
    return {
      members: summaries,
      manifest: { rows: RIGHTS_MANIFEST.length, problems: validateRightsManifest() },
    };
  },
});
