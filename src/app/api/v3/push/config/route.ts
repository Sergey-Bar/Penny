import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { publicVapidKey } from "@/server/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = defineLegacyRoute("v3/push/config", async () =>
  Response.json({ publicKey: publicVapidKey() }),
);
