import { handle, ApiError, readValidatedJson } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import { z } from "zod";
import { pipMessageExists } from "@penny/db";
import { requireV3Database } from "@/server/v3/db";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { isPipEnabled } from "@/server/lib/pip-mode";
import { addFeedback, latestFeedback } from "@/server/pip/repository";

export const dynamic = "force-dynamic";

const schema = z.object({
  messageId: z.number().int().positive(),
  helpful: z.boolean(),
  reason: z.string().trim().max(500).optional(),
});

function threadIdOf(raw: string): number {
  const id = positiveIdString(raw);
  if (id == null) throw new ApiError("Thread not found", 404, "thread_not_found");
  return id;
}

async function assertMessage(
  workspaceId: number,
  threadId: number,
  messageId: number,
): Promise<void> {
  const exists = await pipMessageExists(
    requireV3Database(),
    String(workspaceId),
    threadId,
    messageId,
  );
  if (!exists) throw new ApiError("Message not found", 404, "message_not_found");
}

export const GET = handle(
  "pip/threads/[id]/feedback",
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    if (!isPipEnabled(workspaceId)) throw new ApiError("Pip is disabled", 409, "pip_disabled");
    const threadId = threadIdOf((await context.params).id);
    const messageId = positiveIdString(new URL(request.url).searchParams.get("messageId"));
    if (messageId == null) throw new ApiError("messageId is required", 400, "bad_request");
    await assertMessage(workspaceId, threadId, messageId);
    return NextResponse.json({ helpful: await latestFeedback(workspaceId, messageId) });
  },
);

export const POST = handle(
  "pip/threads/[id]/feedback",
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    if (!isPipEnabled(workspaceId)) throw new ApiError("Pip is disabled", 409, "pip_disabled");
    const threadId = threadIdOf((await context.params).id);
    const body = await readValidatedJson(request, schema);
    await assertMessage(workspaceId, threadId, body.messageId);
    await addFeedback({
      workspaceId,
      threadId,
      messageId: body.messageId,
      helpful: body.helpful,
      reason: body.reason ?? null,
    });
    return NextResponse.json({ ok: true });
  },
);
