import { defineRoute } from "@/server/v3/http/define-route";
import { fitSummary } from "@/server/v3/finance360/service";
import { pensionAnswersSchema } from "@/server/v3/finance360/pension-answers";

export const dynamic = "force-dynamic";

export const POST = defineRoute({
  route: "v3/finance360/pension/fit",
  method: "POST",
  roles: ["admin", "editor", "viewer"],
  body: pensionAnswersSchema,
  idempotent: false,
  handler: async ({ body }) => fitSummary(body),
});
