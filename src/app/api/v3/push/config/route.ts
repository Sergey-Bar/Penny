import { defineRoute } from "@/server/v3/http/define-route";
import { publicVapidKey } from "@/server/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/push/config",
  method: "GET",
  handler: async () => ({ publicKey: publicVapidKey() }),
});
