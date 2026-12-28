import "server-only";

import crypto from "crypto";
import { formatCurrency } from "@/lib/money";
import { requireV3Database, v3Database } from "../v3/db";
import { withWorkspace } from "@penny/db";
import { createCapturedCharge } from "../db/queries/manual-transactions";
import { categorizeLocally } from "../sync/categorize-local";
import { parseBankSms, type CapturedCharge } from "@/lib/quick-add";
import type { Card } from "./categorize";

/** Callback data: s:y:<key> save, s:n:<key> ignore. */
export const SMS_PREFIX = "s:";

declare global {
  var __pennySmsProposals: Map<string, CapturedCharge> | undefined;
}
// The map is a fast cache; proposals are also persisted so a restart does not invalidate a button.
const proposals = () => (globalThis.__pennySmsProposals ??= new Map());

const fmt = (c: CapturedCharge) =>
  `${c.description}\n${formatCurrency(c.amount, "ILS", undefined, 2)} · ${c.date}${c.last4 ? ` · כרטיס ${c.last4}` : ""}`;

async function storeProposal(key: string, charge: CapturedCharge): Promise<void> {
  const client = v3Database();
  if (!client) return;
  const workspace = await client.get<{ id: string }>(
    "SELECT id::text AS id FROM workspaces ORDER BY id LIMIT 1",
  );
  if (!workspace) return;
  await withWorkspace(client, workspace.id, async (tx) => {
    await tx.query(
      `INSERT INTO sms_proposals (key, workspace_id, payload_json) VALUES ($1, $2, $3)
       ON CONFLICT (key) DO UPDATE SET payload_json = EXCLUDED.payload_json, workspace_id = EXCLUDED.workspace_id`,
      [key, workspace.id, JSON.stringify(charge)],
    );
    await tx.query(
      `DELETE FROM sms_proposals WHERE workspace_id = $1 AND id NOT IN (
         SELECT id FROM sms_proposals WHERE workspace_id = $1 ORDER BY id DESC LIMIT 50
       )`,
      [workspace.id],
    );
  });
}

async function loadProposal(key: string, workspaceId: number): Promise<CapturedCharge | undefined> {
  const client = v3Database();
  if (!client) return undefined;
  try {
    const row = await withWorkspace(client, String(workspaceId), (tx) =>
      tx.get<{ payload_json: string }>(
        "SELECT payload_json FROM sms_proposals WHERE key = $1 AND workspace_id = $2",
        [key, String(workspaceId)],
      ),
    );
    return row ? (JSON.parse(row.payload_json) as CapturedCharge) : undefined;
  } catch {
    return undefined;
  }
}

async function dropProposal(key: string, workspaceId: number): Promise<void> {
  proposals().delete(key);
  const client = v3Database();
  if (!client) return;
  try {
    await withWorkspace(client, String(workspaceId), (tx) =>
      tx.query("DELETE FROM sms_proposals WHERE key = $1 AND workspace_id = $2", [
        key,
        String(workspaceId),
      ]),
    );
  } catch {
    // The cache delete is enough for this process; the row expires on the next cleanup.
  }
}

/** A pasted or forwarded card-charge text → a card asking to save it; null when the text is not one. */
export async function smsCard(text: string, today: string): Promise<Card | null> {
  const charge = parseBankSms(text, today);
  if (!charge) return null;
  const key = crypto.randomBytes(6).toString("base64url");
  const map = proposals();
  map.set(key, charge);
  if (map.size > 50) map.delete(map.keys().next().value as string);
  try {
    await storeProposal(key, charge);
  } catch {
    // A locked database should not drop the button; the in-memory proposal still works.
  }
  return {
    text: `💳 לשמור את העסקה?\n${fmt(charge)}`,
    markup: {
      inline_keyboard: [
        [
          { text: "✓ שמירה", callback_data: `${SMS_PREFIX}y:${key}` },
          { text: "✕ התעלמות", callback_data: `${SMS_PREFIX}n:${key}` },
        ],
      ],
    },
  };
}

/** Handles a save/ignore tap; returns the text to put in place of the card. */
export async function smsAction(ws: number, data: string): Promise<string> {
  const parts = data.split(":");
  const verb = parts[1];
  const key = parts.slice(2).join(":");
  const charge =
    (key ? proposals().get(key) : undefined) ?? (key ? await loadProposal(key, ws) : undefined);
  if (!charge) return "פג תוקף ההצעה. שלחו את ההודעה שוב.";
  if (verb !== "y") {
    await dropProposal(key, ws);
    return `לא נשמר.\n${fmt(charge)}`;
  }
  try {
    await createCapturedCharge(ws, charge, requireV3Database());
  } catch {
    // Keep the proposal so a transient database error can be retried with the same button.
    return `שגיאה בשמירת העסקה. נסו שוב.\n${fmt(charge)}`;
  }
  await dropProposal(key, ws);
  try {
    categorizeLocally(ws);
  } catch {
    // The charge is already saved safely; a categorization failure can wait for the next sync.
  }
  return `✓ נשמר כעסקה ממתינה. כשהעסקה תגיע מהבנק היא תחליף אותה.\n${fmt(charge)}`;
}
