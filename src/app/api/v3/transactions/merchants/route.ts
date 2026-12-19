import { NextResponse } from "next/server";
import { getMerchantRows } from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

/** Every merchant with how often and how much, for Settings > Payees. */
export const GET = defineLegacyRoute("v3/transactions/merchants", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  return NextResponse.json({
    merchants: await getMerchantRows(db, v3WorkspaceId(request)),
  });
});
