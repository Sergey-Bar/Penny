import "server-only";

import { NextResponse } from "next/server";
import { ApiError, handle } from "@/server/lib/api-error";
import { requireOpsAdmin } from "@/server/lib/ops-auth";
import { pollEmail } from "@/server/email/poll";
import { getEmailIngestConfig } from "@/server/email/config";

export const POST = handle("integrations/email/poll", async (request: Request) => {
  requireOpsAdmin(request);
  const config = getEmailIngestConfig();
  if (!config)
    throw new ApiError("Email ingestion is not configured.", 400, "email_not_configured");
  if (!config.enabled) throw new ApiError("Email ingestion is off.", 400, "email_disabled");
  return NextResponse.json(await pollEmail({ config }));
});
