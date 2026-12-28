import {
  answerHapoalimSms,
  pendingHapoalimSms,
  hapoalimSmsEnabled,
} from "@/server/sync/hapoalim-sms";
import { handle, readJson } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { deliverOtp, listPendingOtps } from "@/server/sync/otp-bridge";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { safePositiveInt } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";

export const GET = handle("sync/otp", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  return NextResponse.json(
    {
      pending: listPendingOtps(workspaceId),
      ...(hapoalimSmsEnabled()
        ? { hapoalimEnabled: true, hapoalim: pendingHapoalimSms(request, workspaceId) }
        : {}),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
});

export const POST = handle("sync/otp", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);

  let body: { syncRunId?: number; code?: string; challengeId?: unknown; cancel?: unknown };
  try {
    body = (await readJson(request)) as typeof body;
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON body." }, { status: 400 });
  }

  if (body?.challengeId !== undefined) {
    const cancel = body.cancel === true;
    if (
      (body.cancel !== undefined && !cancel) ||
      typeof body.challengeId !== "string" ||
      body.syncRunId !== undefined ||
      (cancel
        ? body.code !== undefined
        : typeof body.code !== "string" || !/^[0-9]{4,8}$/.test(body.code))
    )
      return NextResponse.json({ success: false }, { status: 400 });
    const ok = answerHapoalimSms(
      request,
      workspaceId,
      body.challengeId,
      cancel ? undefined : body.code,
    );
    return NextResponse.json({ success: ok }, { status: ok ? 200 : 410 });
  }
  const syncRunId = safePositiveInt(body.syncRunId);
  const code = typeof body.code === "string" ? body.code.trim() : "";

  if (syncRunId == null) {
    return NextResponse.json(
      { success: false, message: "syncRunId is required." },
      { status: 400 },
    );
  }
  if (!code) {
    return NextResponse.json({ success: false, message: "code is required." }, { status: 400 });
  }

  const result = deliverOtp(syncRunId, workspaceId, code);
  if (!result.ok) {
    return NextResponse.json(
      { success: false, message: result.reason ?? "Could not deliver OTP." },
      { status: 410 },
    );
  }

  return NextResponse.json({ success: true });
});
