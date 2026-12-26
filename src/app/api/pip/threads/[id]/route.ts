import { handle, ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { isPipEnabled } from "@/server/lib/pip-mode";
import { deleteThread, getThread, listMessages } from "@/server/pip/repository";

export const dynamic = "force-dynamic";

function idOf(raw: string): number {
  const id = positiveIdString(raw);
  if (id == null) throw new ApiError("Thread not found", 404, "thread_not_found");
  return id;
}

export const GET = handle(
  "pip/threads/[id]",
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    if (!isPipEnabled(workspaceId)) throw new ApiError("Pip is disabled", 409, "pip_disabled");
    const threadId = idOf((await context.params).id);
    const thread = await getThread(workspaceId, threadId);
    if (!thread) throw new ApiError("Thread not found", 404, "thread_not_found");
    return NextResponse.json({ thread, messages: await listMessages(workspaceId, threadId) });
  },
);

export const DELETE = handle(
  "pip/threads/[id]",
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    if (!isPipEnabled(workspaceId)) throw new ApiError("Pip is disabled", 409, "pip_disabled");
    const deleted = await deleteThread(workspaceId, idOf((await context.params).id));
    if (!deleted) throw new ApiError("Thread not found", 404, "thread_not_found");
    return NextResponse.json({ ok: true });
  },
);
