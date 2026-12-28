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

export const dynamic = "force-dynamic";

export const GET = handle("webhooks", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const [endpoints, deliveries] = await Promise.all([
    listWebhookEndpoints(workspaceId),
    listWebhookDeliveries(workspaceId),
  ]);
  return NextResponse.json({
    endpoints: endpoints.map(({ secret: _secret, ...endpoint }) => endpoint),
    deliveries,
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
      await registerWebhookEndpoint(getWorkspaceIdFromRequest(request), {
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
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id < 1)
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  const ok = await deleteWebhookEndpoint(getWorkspaceIdFromRequest(request), id);
  return ok
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "not found" }, { status: 404 });
});
