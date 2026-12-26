import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import {
  createExternalPayment,
  externalPaymentSummary,
  listExternalPayments,
} from "@/server/household/external-payments";

export const dynamic = "force-dynamic";

export const GET = handle("household/external-payments", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  return NextResponse.json({
    payments: await listExternalPayments(workspaceId),
    summary: await externalPaymentSummary(workspaceId),
  });
});

export const POST = handle("household/external-payments", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  const payment = await createExternalPayment(getWorkspaceIdFromRequest(request), body);
  if (!payment) return NextResponse.json({ error: "invalid payment" }, { status: 400 });
  return NextResponse.json(payment, { status: 201 });
});
