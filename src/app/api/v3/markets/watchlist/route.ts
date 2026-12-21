import { addWatchedSymbol, listWatchedSymbols, removeWatchedSymbol } from "@penny/db";
import { normalizeSymbol } from "@/lib/markets";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/markets/watchlist",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    symbols: await listWatchedSymbols(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/markets/watchlist",
  method: "POST",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const symbol = normalizeSymbol((body as { symbol?: unknown } | null)?.symbol);
    if (!symbol) throw new ApiError("Invalid symbol", 400, "bad_request");
    await addWatchedSymbol(client, workspace.workspaceId, symbol);
    return { symbol };
  },
});

export const DELETE = defineRoute({
  route: "v3/markets/watchlist",
  method: "DELETE",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const symbol = normalizeSymbol((body as { symbol?: unknown } | null)?.symbol);
    if (!symbol) throw new ApiError("Invalid symbol", 400, "bad_request");
    await removeWatchedSymbol(client, workspace.workspaceId, symbol);
    return new Response(null, { status: 204 });
  },
});
