import type Database from "better-sqlite3";

export interface Account {
  account: string;
  provider: string;
}

export const DANA_BANK: Account = { account: "12-345-000001", provider: "hapoalim" };
export const YOAV_BANK: Account = { account: "10-800-000002", provider: "leumi" };
export const DANA_CARD: Account = { account: "0001", provider: "isracard" };
export const YOAV_CARD: Account = { account: "0002", provider: "max" };
export const CASH: Account = { account: "cash", provider: "cash" };

export const DANA = "dana";
export const YOAV = "yoav";

/**
 * The rows the connection screens read: Settings › Banks shows one tile per credential, and the
 * sidebar's sync status is empty without them. The ciphertext is a fixed placeholder on purpose:
 * demo mode never decrypts it, because sync and sign-in are switched off there.
 */
export function seedConnections(
  db: Database.Database,
  ws: number,
  today: string,
): Map<string, number> {
  const insert = db.prepare(
    `INSERT INTO bank_credentials
       (workspace_id, provider, label, credentials_encrypted, iv, auth_tag, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const placeholder = Buffer.from("penny-demo");
  const connections: [string, string][] = [
    [DANA_BANK.provider, "דנה · הפועלים"],
    [YOAV_BANK.provider, "יואב · לאומי"],
    [DANA_CARD.provider, "ישראכרט"],
    [YOAV_CARD.provider, "מקס"],
    ["openBanking", "הפועלים · חיבור פתוח"],
  ];
  const ids = new Map<string, number>();
  for (const [provider, label] of connections) {
    const id = Number(
      insert.run(
        ws,
        provider,
        label,
        placeholder,
        Buffer.alloc(16),
        Buffer.alloc(16),
        `${today}T05:55:00`,
        `${today}T06:01:00`,
      ).lastInsertRowid,
    );
    ids.set(provider, id);
  }
  return ids;
}

export function seedAccounts(db: Database.Database, ws: number): void {
  const balance = db.prepare(
    `INSERT INTO account_balances (workspace_id, provider, account_number, balance, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(workspace_id, provider, account_number) WHERE account_id IS NULL DO UPDATE SET balance = excluded.balance, updated_at = excluded.updated_at`,
  );
  balance.run(ws, DANA_BANK.provider, DANA_BANK.account, 18_450);
  balance.run(ws, YOAV_BANK.provider, YOAV_BANK.account, 6_230);
  balance.run(ws, DANA_CARD.provider, DANA_CARD.account, -2_150);
  balance.run(ws, YOAV_CARD.provider, YOAV_CARD.account, -1_340);
}
