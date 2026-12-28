import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { countPendingInbox, listInbox } from "@/server/documents/repository";
import type { DocumentStatus } from "@/lib/documents";
import { parseListQuery } from "@/server/lib/http/list";

export const dynamic = "force-dynamic";

const STATUSES: DocumentStatus[] = [
  "pending",
  "extracting",
  "needs_review",
  "approved",
  "rejected",
  "failed",
];

/** GET /api/inbox — proposals and their state; nothing here is applied to the ledger. */
export const GET = handle("inbox", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const url = new URL(request.url);
  const list = parseListQuery(request.url, {
    defaultLimit: 100,
    maxLimit: 500,
    allowedSort: ["created_at"],
    defaultSort: "created_at",
    defaultOrder: "desc",
  });
  const status = url.searchParams.get("status");
  return NextResponse.json({
    documents: await listInbox(workspaceId, {
      limit: list.limit,
      offset: list.offset,
      status: STATUSES.includes(status as DocumentStatus) ? (status as DocumentStatus) : undefined,
    }),
    pending: await countPendingInbox(workspaceId),
    limit: list.limit,
    offset: list.offset,
  });
});
