import { defineRoute } from "@/server/v3/http/define-route";
import { comparePension } from "@/server/v3/finance360/service";
import { pensionAnswersSchema } from "@/server/v3/finance360/pension-answers";

export const dynamic = "force-dynamic";

export const POST = defineRoute({
  route: "v3/finance360/pension/compare",
  method: "POST",
  roles: ["admin", "editor", "viewer"],
  body: pensionAnswersSchema,
  idempotent: false,
  handler: async ({ client, workspace, body }) =>
    comparePension(client, workspace.workspaceId, body),
});
