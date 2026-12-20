import { z } from "zod";
import { createAsset } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const createAssetSchema = z.object({
  name: z.string().trim().min(1).max(200),
  value: z.string().min(1).max(40),
  isLiability: z.boolean().optional(),
  type: z.string().trim().max(60).optional(),
});

export const POST = defineRoute({
  route: "v3/assets",
  method: "POST",
  roles: ["admin", "editor"],
  body: createAssetSchema,
  status: 201,
  handler: async ({ client, workspace, body }) =>
    createAsset(client, workspace.workspaceId, {
      name: body.name,
      value: body.value,
      isLiability: body.isLiability === true,
      type: body.type,
    }),
});
