import type Database from "better-sqlite3";
import { addDays, addMonths, monthDate, monthKey } from "@/server/lib/date-utils";
import { normalizeMerchant } from "@/lib/merchant-normalize";
import {
  CASH,
  DANA,
  DANA_BANK,
  DANA_CARD,
  YOAV,
  YOAV_BANK,
  YOAV_CARD,
  type Account,
} from "./accounts";

interface TxOptions {
  category?: string;
  kind?: "expense" | "income" | "transfer";
  status?: "completed" | "pending";
  type?: "normal" | "installments";
  installment?: { number: number; total: number };
  owner?: string | null;
  businessShare?: number;
  excluded?: boolean;
  needsReview?: boolean;
  /** Card statement date. Defaults to the transaction date (bank rows). */
  billingDate?: string;
  /** A purchase abroad: its amount in the original currency (the row's amount stays in shekels). */
  original?: { amount: number; currency: string };
}

// Deterministic "random", so every demo looks the same.
let random = 20261117;
const rand = () => {
  random = (random * 16807) % 2147483647;
  return random / 2147483647;
};
const between = (min: number, max: number) => Math.round((min + rand() * (max - min)) * 100) / 100;
const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)];

const SHOPS = [
  ["שופרסל דיל", "Groceries", 180, 520],
  ["רמי לוי", "Groceries", 250, 700],
  ["סופר פארם", "Health", 40, 180],
  ["קפה לנדוור", "Coffee & Cafes", 35, 120],
  ["מקדונלדס", "Restaurants", 45, 110],
  ["פז דלק", "Fuel", 200, 380],
  ["זארה", "Clothing & Shoes", 120, 450],
  ["איקאה", "Furniture", 90, 600],
  ["סינמה סיטי", "Entertainment", 80, 160],
] as const;

export function seedTransactions(
  db: Database.Database,
  ws: number,
  today: string,
  credentials: Map<string, number>,
): (name: string | undefined) => number | null {
  // Some values below are "random", but a stable seed makes every demo look the same.
  random = 20261117;

  const runs = new Map<string, number>();
  const runId = (provider: string): number => {
    const existing = runs.get(provider);
    if (existing != null) return existing;
    const id = Number(
      db
        .prepare(
          `INSERT INTO sync_runs (workspace_id, provider, credential_id, started_at, completed_at, status, scrape_from_date)
         VALUES (?, ?, ?, ?, ?, 'completed', ?)`,
        )
        .run(
          ws,
          provider,
          credentials.get(provider) ?? null,
          `${today}T06:00:00`,
          `${today}T06:01:00`,
          addMonths(today, -6),
        ).lastInsertRowid,
    );
    runs.set(provider, id);
    return id;
  };
  // Open banking has no rows of its own in the demo (the bank's rows are the hapoalim ones), but without a
  // completed run it would read as "never synced" and the app would nudge the visitor to sync.
  runId("openBanking");

  const categories = new Map(
    (
      db
        .prepare(
          `SELECT id, name FROM categories
           WHERE workspace_id = ? AND id NOT IN (SELECT parent_id FROM categories WHERE parent_id IS NOT NULL)`,
        )
        .all(ws) as { id: number; name: string }[]
    ).map((c) => [c.name, c.id]),
  );
  const categoryId = (name: string | undefined) => (name ? (categories.get(name) ?? null) : null);

  let seq = 0;
  const add = (
    account: Account,
    date: string,
    description: string,
    amount: number,
    options: TxOptions = {},
  ): number | null => {
    // Demo data never runs ahead of today: the forecast should look forward on its own.
    if (date > today) return null;
    const kind = options.kind ?? (amount > 0 ? "income" : "expense");
    const category = categoryId(options.category);
    const id = Number(
      db
        .prepare(
          `INSERT INTO transactions (
             workspace_id, account_number, date, processed_date, original_amount, original_currency,
             charged_amount, charged_currency, description, type, status, category_id, category_source,
             provider, credential_id, sync_run_id, dedup_hash, kind, needs_review, is_excluded, owner, business_share_pct,
             installment_number, installment_total, merchant_key)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'ILS', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          ws,
          account.account,
          date,
          options.billingDate ?? date,
          options.original?.amount ?? amount,
          options.original?.currency ?? "ILS",
          amount,
          description,
          options.type ?? "normal",
          options.status ?? "completed",
          category,
          category ? "user" : null,
          account.provider,
          credentials.get(account.provider) ?? null,
          runId(account.provider),
          `demo:${++seq}`,
          kind,
          options.needsReview ? 1 : 0,
          options.excluded ? 1 : 0,
          options.owner ?? null,
          options.businessShare ?? 0,
          options.installment?.number ?? null,
          options.installment?.total ?? null,
          normalizeMerchant(description),
        ).lastInsertRowid,
    );
    return id;
  };

  const months = [-4, -3, -2, -1, 0].map((k) => monthKey(today, k));
  let tripTxn: number | null = null;
  let businessTxn: number | null = null;

  months.forEach((month, index) => {
    const year = Number(month.slice(0, 4));
    const monthNumber = Number(month.slice(5, 7));
    // Early in the month, future demo days would be skipped; keep the demo complete on any date.
    const latestDay = index === months.length - 1 ? Number(today.slice(8, 10)) : 31;
    const day = (d: number) => monthDate(year, monthNumber, Math.min(d, latestDay));
    const next = monthKey(today, -4 + index + 1);
    const statement = monthDate(Number(next.slice(0, 4)), Number(next.slice(5, 7)), 10);

    // Money in.
    add(DANA_BANK, day(1), 'משכורת - חברת אלפא בע"מ', 16_500, {
      category: "Salary",
      kind: "income",
      owner: DANA,
    });
    add(YOAV_BANK, day(9), "משכורת - בטא טכנולוגיות", 13_800, {
      category: "Salary",
      kind: "income",
      owner: YOAV,
    });

    // Regular bank debits: the things the forecast should learn.
    add(YOAV_BANK, day(2), "משכנתא - בנק לאומי", -5_200, { category: "Mortgage", owner: YOAV });
    add(DANA_BANK, day(15), "עיריית תל אביב - ארנונה", -680, { category: "Arnona", owner: DANA });
    add(DANA_BANK, day(18), "מי אביבים - מים", -185, { category: "Water", owner: DANA });
    add(DANA_BANK, day(20), "חברת החשמל", -between(380, 620), {
      category: "Electricity",
      owner: DANA,
    });
    add(YOAV_BANK, day(12), "הוראת קבע לחסכון", -1_000, { category: "Savings", owner: YOAV });
    add(YOAV_BANK, day(6), "הפניקס - ביטוח דירה", -120, { category: "Insurance", owner: YOAV });
    add(YOAV_BANK, day(7), "מנורה - ביטוח חיים", -85, { category: "Life Insurance", owner: YOAV });
    add(DANA_BANK, day(8), "כלל - ביטוח רכב", -210, { category: "Car Insurance", owner: DANA });
    add(DANA_BANK, day(14), "פרטנר תקשורת - סלולר", -99, { category: "Mobile Phone", owner: DANA });

    // Between the two of them, both sides of a transfer.
    add(DANA_BANK, day(4), "העברה לחשבון יואב", -4_000, {
      kind: "transfer",
      category: "Transfers",
      owner: DANA,
    });
    add(YOAV_BANK, day(4), "העברה מחשבון דנה", 4_000, {
      kind: "transfer",
      category: "Transfers",
      owner: YOAV,
    });

    // Card purchases, charged on the next statement.
    for (let i = 0; i < 14; i++) {
      const [name, category, min, max] = pick(SHOPS);
      add(DANA_CARD, day(1 + Math.floor(rand() * 27)), name, -between(min, max), {
        category,
        owner: DANA,
        billingDate: statement,
      });
    }
    for (let i = 0; i < 10; i++) {
      const [name, category, min, max] = pick(SHOPS);
      add(YOAV_CARD, day(1 + Math.floor(rand() * 27)), name, -between(min, max), {
        category,
        owner: YOAV,
        billingDate: statement,
      });
    }

    // Subscriptions look the same every month, so recurring detection can find them.
    add(DANA_CARD, day(3), "נטפליקס", -54.9, {
      category: "Subscriptions",
      owner: DANA,
      billingDate: statement,
    });
    add(DANA_CARD, day(3), "ספוטיפיי", -23.9, {
      category: "Subscriptions",
      owner: DANA,
      billingDate: statement,
    });
    add(DANA_CARD, day(10), "אפל אייפון 15", -350, {
      category: "Shopping",
      owner: DANA,
      billingDate: statement,
      type: "installments",
      installment: { number: index + 1, total: 12 },
    });
    add(YOAV_CARD, day(5), "הולמס פלייס", -289, {
      category: "Sports & Hobbies",
      owner: YOAV,
      billingDate: statement,
    });

    // A few cash rows, with owners, so the split views have something to show.
    add(CASH, day(16), "שוק הכרמל", -between(90, 180), { category: "Groceries", owner: DANA });
    add(CASH, day(22), "מונית", -between(45, 80), { category: "Transport", owner: YOAV });
    add(CASH, day(25), "מתנה ליום הולדת", -150, { category: "Gifts & Events", owner: DANA });

    if (index === 3) {
      tripTxn = add(DANA_CARD, day(20), "טיסות ליפן - אל על", -3_200, {
        category: "Travel",
        owner: DANA,
        billingDate: statement,
      });
    }
    if (index === 4) {
      const businessDay = day(16);
      if (businessDay <= today) {
        businessTxn = add(DANA_CARD, businessDay, "Adobe Creative Cloud", -119, {
          category: "Subscriptions",
          owner: DANA,
          billingDate: statement,
          businessShare: 100,
        });
        add(DANA_BANK, businessDay, "תשלום מלקוח - סטודיו דנה", 2_500, {
          category: "Freelance & Side Income",
          kind: "income",
          owner: DANA,
          businessShare: 100,
        });
      }
      add(DANA_CARD, day(2), "חנות לא מזוהה", -180, {
        owner: DANA,
        billingDate: statement,
        needsReview: true,
      });
      add(YOAV_CARD, day(4), "ATS", -60, {
        owner: YOAV,
        billingDate: statement,
        needsReview: true,
      });
      // Two purchases abroad, so the transactions table shows original amounts beside shekels.
      add(YOAV_CARD, day(6), "AMAZON.COM", -186.4, {
        category: "Furniture",
        owner: YOAV,
        billingDate: statement,
        original: { amount: -49.99, currency: "USD" },
      });
      add(DANA_CARD, day(9), "ZALANDO", -158.2, {
        category: "Clothing & Shoes",
        owner: DANA,
        billingDate: statement,
        original: { amount: -39.9, currency: "EUR" },
      });
      // Still pending: not on a statement yet, so the card forecast expects it on the next one.
      add(DANA_CARD, today, "Zara", -239, {
        category: "Clothing & Shoes",
        owner: DANA,
        status: "pending",
        billingDate: statement,
      });
    }
  });

  // One refund, so the charts also know about positive expenses (still kind 'expense', like a real refund).
  add(DANA_CARD, addDays(today, -20), "החזר - זארה", 129, {
    kind: "expense",
    category: "Clothing & Shoes",
    owner: DANA,
    billingDate: addDays(today, -10),
  });

  // Card statements leave the bank that pays the card, one month after the purchases.
  const cardTotals = db
    .prepare(
      `SELECT account_number AS account, substr(processed_date, 1, 10) AS billingDate, SUM(charged_amount) AS total
       FROM transactions
       WHERE workspace_id = ? AND provider IN (?, ?) AND kind = 'expense' AND status = 'completed'
       GROUP BY account_number, billingDate
       HAVING total < 0`,
    )
    .all(ws, DANA_CARD.provider, YOAV_CARD.provider) as {
    account: string;
    billingDate: string;
    total: number;
  }[];
  for (const bill of cardTotals) {
    const toDana = bill.account === DANA_CARD.account;
    add(
      toDana ? DANA_BANK : YOAV_BANK,
      bill.billingDate,
      toDana ? "ישראכרט" : "מקס איט פיננסים",
      Math.round(bill.total * 100) / 100,
      {
        kind: "transfer",
        category: "Transfers",
        owner: toDana ? DANA : YOAV,
      },
    );
  }

  // Tags make the tag split and the tag filter non-empty.
  const tag = db.prepare(
    "INSERT OR IGNORE INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (?, ?, ?)",
  );
  if (tripTxn) tag.run(ws, tripTxn, "חופשה");
  if (businessTxn) tag.run(ws, businessTxn, "עסק");

  return categoryId;
}
