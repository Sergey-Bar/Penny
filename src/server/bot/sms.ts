import "server-only";

import crypto from "crypto";
import { formatCurrency } from "@/lib/money";
import { getDb } from "../db/index";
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

interface ProposalRow {
  payload_json: string;
}

function storeProposal(key: string, charge: CapturedCharge): void {
  const db = getDb();
  const workspace = db.prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as
    { id: number } | undefined;
  db.prepare(
    `INSERT OR REPLACE INTO sms_proposals (key, workspace_id, payload_json) VALUES (?, ?, ?)`,
  ).run(key, workspace?.id ?? null, JSON.stringify(charge));
  db.prepare(
    `DELETE FROM sms_proposals WHERE id NOT IN (SELECT id FROM sms_proposals ORDER BY id DESC LIMIT 50)`,
  ).run();
}

function loadProposal(key: string): CapturedCharge | undefined {
  try {
    const row = getDb().prepare("SELECT payload_json FROM sms_proposals WHERE key = ?").get(key) as
      ProposalRow | undefined;
    return row ? (JSON.parse(row.payload_json) as CapturedCharge) : undefined;
  } catch {
    return undefined;
  }
}

function dropProposal(key: string): void {
  proposals().delete(key);
  try {
    getDb().prepare("DELETE FROM sms_proposals WHERE key = ?").run(key);
  } catch {
    // The cache delete is enough for this process; the row expires on the next cleanup.
  }
}

/** A pasted or forwarded card-charge text → a card asking to save it; null when the text is not one. */
export function smsCard(text: string, today: string): Card | null {
  const charge = parseBankSms(text, today);
  if (!charge) return null;
  const key = crypto.randomBytes(6).toString("base64url");
  const map = proposals();
  map.set(key, charge);
  if (map.size > 50) map.delete(map.keys().next().value as string);
  try {
    storeProposal(key, charge);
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
export function smsAction(ws: number, data: string): string {
  const parts = data.split(":");
  const verb = parts[1];
  const key = parts.slice(2).join(":");
  const charge = (key ? proposals().get(key) : undefined) ?? (key ? loadProposal(key) : undefined);
  if (!charge) return "פג תוקף ההצעה. שלחו את ההודעה שוב.";
  if (verb !== "y") {
    dropProposal(key);
    return `לא נשמר.\n${fmt(charge)}`;
  }
  try {
    createCapturedCharge(getDb(), ws, charge);
  } catch {
    // Keep the proposal so a transient database error can be retried with the same button.
    return `שגיאה בשמירת העסקה. נסו שוב.\n${fmt(charge)}`;
  }
  dropProposal(key);
  try {
    categorizeLocally(ws);
  } catch {
    // The charge is already saved safely; a categorization failure can wait for the next sync.
  }
  return `✓ נשמר כעסקה ממתינה. כשהעסקה תגיע מהבנק היא תחליף אותה.\n${fmt(charge)}`;
}
