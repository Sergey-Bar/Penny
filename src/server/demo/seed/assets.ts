import type Database from "better-sqlite3";
import { monthDate, monthKey } from "@/server/lib/date-utils";

/** Investment houses that are wired to a scraper, shown as connected with a last sync. */
export function seedPensionConnections(db: Database.Database, ws: number, today: string): void {
  const insert = db.prepare(
    `INSERT INTO pension_connections
       (workspace_id, fund_id, credentials_encrypted, iv, auth_tag, last_sync_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const placeholder = Buffer.from("penny-demo");
  for (const fundId of ["meitav", "harel", "migdal"]) {
    insert.run(ws, fundId, placeholder, Buffer.alloc(16), Buffer.alloc(16), `${today}T06:30:00`);
  }
}

export function seedAssets(db: Database.Database, ws: number, today: string): void {
  const asset = db.prepare(
    `INSERT INTO assets (workspace_id, name, type, currency, manual_value, cost_basis, liquid, is_liability, note,
       fee_deposit, fee_balance, monthly_deposit, interest_rate, monthly_payment,
       city, street, rooms, size_m2, purchase_price, purchase_month)
     VALUES (?, ?, ?, 'ILS', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const snapshot = db.prepare(
    "INSERT OR REPLACE INTO asset_snapshots (asset_id, date, value_ils) VALUES (?, ?, ?)",
  );

  const addAsset = (
    a: {
      name: string;
      type: string;
      value: number;
      cost?: number;
      liquid?: boolean;
      liability?: boolean;
      note?: string | null;
      feeDeposit?: number | null;
      feeBalance?: number | null;
      monthlyDeposit?: number | null;
      interestRate?: number | null;
      monthlyPayment?: number | null;
      city?: string | null;
      street?: string | null;
      rooms?: number | null;
      sizeM2?: number | null;
      purchasePrice?: number | null;
      purchaseMonth?: string | null;
    },
    monthlyGrowth: number,
  ) => {
    const id = Number(
      asset.run(
        ws,
        a.name,
        a.type,
        a.value,
        a.cost ?? null,
        a.liquid === false ? 0 : 1,
        a.liability ? 1 : 0,
        a.note ?? null,
        a.feeDeposit ?? null,
        a.feeBalance ?? null,
        a.monthlyDeposit ?? null,
        a.interestRate ?? null,
        a.monthlyPayment ?? null,
        a.city ?? null,
        a.street ?? null,
        a.rooms ?? null,
        a.sizeM2 ?? null,
        a.purchasePrice ?? null,
        a.purchaseMonth ?? null,
      ).lastInsertRowid,
    );
    for (let k = 6; k >= 0; k--) {
      const key = monthKey(today, -k);
      const date = k === 0 ? today : monthDate(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 1);
      const value = Math.round(a.value / Math.pow(1 + monthlyGrowth, k));
      snapshot.run(id, date, value);
    }
  };

  addAsset(
    { name: "חיסכון לחופשה", type: "deposit", value: 24_000, note: "קרן נזילה ליעד משפחתי" },
    0.002,
  );
  addAsset(
    {
      name: "קרן השתלמות",
      type: "study_fund",
      value: 86_500,
      feeDeposit: 1.5,
      feeBalance: 1.05,
      monthlyDeposit: 500,
      liquid: false,
      purchaseMonth: "2021-09",
    },
    0.008,
  );
  addAsset(
    {
      name: "פנסיה - מיטב",
      type: "pension",
      value: 240_000,
      feeDeposit: 1.8,
      feeBalance: 0.4,
      monthlyDeposit: 1_800,
      liquid: false,
    },
    0.007,
  );
  addAsset(
    { name: "תיק השקעות", type: "fund", value: 120_000, cost: 100_000, note: "קרנות סל עולמיות" },
    0.01,
  );
  addAsset(
    {
      name: "דירת מגורים",
      type: "real_estate",
      value: 2_650_000,
      liquid: false,
      city: "תל אביב",
      street: "הרצל 12",
      rooms: 4,
      sizeM2: 92,
      purchasePrice: 2_150_000,
      purchaseMonth: "2019-06",
    },
    0.004,
  );
  addAsset(
    {
      name: "משכנתא - לאומי",
      type: "mortgage",
      value: 905_000,
      cost: 1_200_000,
      liability: true,
      liquid: false,
      interestRate: 4.6,
      monthlyPayment: 5_200,
    },
    -0.0035,
  );
  addAsset(
    {
      name: "הלוואת רכב",
      type: "loan",
      value: 42_000,
      cost: 90_000,
      liability: true,
      liquid: false,
      interestRate: 6.5,
      monthlyPayment: 1_350,
    },
    -0.015,
  );
}
