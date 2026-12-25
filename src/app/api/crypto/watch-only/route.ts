import { NextResponse } from "next/server";
import { handle, domainMessage } from "@/server/lib/api-error";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import {
  addWatchOnlyWallet,
  deleteWatchOnlyWallet,
  listWatchOnlyWallets,
} from "@/server/crypto/watch-only";
import { positiveIdString } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";

export const GET = handle("crypto/watch-only", async (request: Request) => {
  return NextResponse.json({
    wallets: listWatchOnlyWallets(getWorkspaceIdFromRequest(request)),
  });
});

export const POST = handle("crypto/watch-only", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as {
    label?: string;
    network?: string;
    address?: string;
  } | null;
  try {
    const wallet = addWatchOnlyWallet(getWorkspaceIdFromRequest(request), {
      label: body?.label ?? "",
      network: body?.network ?? "",
      address: body?.address ?? "",
    });
    return NextResponse.json({ wallet }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: domainMessage(error) ?? "Invalid wallet" }, { status: 400 });
  }
});

export const DELETE = handle("crypto/watch-only", async (request: Request) => {
  const id = positiveIdString(new URL(request.url).searchParams.get("id"));
  if (id == null) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  const ok = deleteWatchOnlyWallet(getWorkspaceIdFromRequest(request), id);
  return ok
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "not found" }, { status: 404 });
});
