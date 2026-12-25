import { NextResponse } from "next/server";
import { handle } from "@/server/lib/api-error";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import {
  deleteWebhookEndpoint,
  deliverDueWebhooks,
  listWebhookDeliveries,
  listWebhookEndpoints,
  registerWebhookEndpoint,
} from "@/server/webhooks/service";
import { positiveIdString } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";

export const GET = handle("webhooks", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  return NextResponse.json({
    endpoints: listWebhookEndpoints(workspaceId),
    deliveries: listWebhookDeliveries(workspaceId),
  });
});

export const POST = handle("webhooks", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as {
    url?: string;
    events?: unknown;
    action?: string;
  } | null;
  if (body?.action === "deliver") {
    return NextResponse.json(await deliverDueWebhooks(getWorkspaceIdFromRequest(request)));
  }
  try {
    return NextResponse.json(
      registerWebhookEndpoint(getWorkspaceIdFromRequest(request), {
        url: body?.url ?? "",
        events: body?.events,
      }),
      { status: 201 },
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid webhook" },
      { status: 400 },
    );
  }
});

export const DELETE = handle("webhooks", async (request: Request) => {
  const id = positiveIdString(new URL(request.url).searchParams.get("id"));
  if (id == null) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  const ok = deleteWebhookEndpoint(getWorkspaceIdFromRequest(request), id);
  return ok
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "not found" }, { status: 404 });
});
