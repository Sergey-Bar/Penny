import { handle } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { readBoundedFormData } from "@/server/lib/import/request";
import {
  addVaultDocument,
  expiringVaultDocuments,
  listVaultDocuments,
  MAX_VAULT_FILE,
  VAULT_CATEGORIES,
  type VaultCategory,
  type VaultLinkType,
} from "@/server/vault/storage";

export const dynamic = "force-dynamic";

export const GET = handle("vault", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const [documents, expiring] = await Promise.all([
    listVaultDocuments(workspaceId),
    expiringVaultDocuments(workspaceId),
  ]);
  return NextResponse.json({ documents, expiring });
});

/** Multipart: file, an optional category and an optional display name. */
export const POST = handle("vault", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const form = await readBoundedFormData(request, MAX_VAULT_FILE + 1024 * 1024);
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "a file is required" }, { status: 400 });
  }
  if (file.size === 0) return NextResponse.json({ error: "empty file" }, { status: 400 });
  if (file.size > MAX_VAULT_FILE) {
    return NextResponse.json({ error: "file is too large" }, { status: 413 });
  }
  const categoryValue = String(form.get("category") ?? "other");
  const category = VAULT_CATEGORIES.includes(categoryValue as VaultCategory)
    ? (categoryValue as VaultCategory)
    : "other";
  const name = String(form.get("name") ?? file.name ?? "document");
  const tags = String(form.get("tags") ?? "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
  const linkedTypeValue = String(form.get("linkedType") ?? "");
  const linkedType: VaultLinkType | null =
    linkedTypeValue === "account" ||
    linkedTypeValue === "policy" ||
    linkedTypeValue === "property" ||
    linkedTypeValue === "person"
      ? linkedTypeValue
      : null;
  const linkedIdRaw = String(form.get("linkedId") ?? "");
  const linkedId = linkedIdRaw === "" ? null : positiveIdString(linkedIdRaw);
  if (linkedIdRaw !== "" && linkedId == null)
    return NextResponse.json({ error: "invalid linkedId" }, { status: 400 });
  const document = await addVaultDocument(
    workspaceId,
    {
      name,
      mime: file.type || "application/octet-stream",
      data: Buffer.from(await file.arrayBuffer()),
    },
    category,
    {
      expiresAt: String(form.get("expiresAt") ?? "") || null,
      tags,
      owner: String(form.get("owner") ?? "") || null,
      linkedType,
      linkedId,
    },
  );
  if (!document) {
    return NextResponse.json({ error: "unsupported file type" }, { status: 415 });
  }
  return NextResponse.json(document, { status: 201 });
});
