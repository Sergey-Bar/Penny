import { handle } from "@/server/lib/api-error";
import { publicVapidKey } from "@/server/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle("v3/push/config", async () =>
  Response.json({ publicKey: publicVapidKey() }),
);
