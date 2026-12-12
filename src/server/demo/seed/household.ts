import type Database from "better-sqlite3";
import { RECOMMENDED_VERSION } from "@/lib/recommended-setup";
import { DANA, DANA_BANK, DANA_CARD, YOAV, YOAV_BANK, YOAV_CARD } from "./accounts";

export function seedProfiles(db: Database.Database, ws: number): void {
  const existing = db
    .prepare("SELECT id FROM profiles WHERE workspace_id = ? ORDER BY id")
    .all(ws) as { id: number }[];
  const insert = db.prepare(
    "INSERT INTO profiles (workspace_id, name, avatar_emoji, avatar_color) VALUES (?, ?, ?, ?)",
  );
  const update = db.prepare(
    "UPDATE profiles SET name = ?, avatar_emoji = ?, avatar_color = ? WHERE id = ?",
  );
  if (existing[0]) update.run("דנה", "@fox", "#7c5cff", existing[0].id);
  else insert.run(ws, "דנה", "@fox", "#7c5cff");
  if (existing.length < 2) insert.run(ws, "יואב", "@bear", "#2fa7c9");
}

export function seedSettings(
  db: Database.Database,
  ws: number,
  today: string,
  writeGlobals: boolean,
): void {
  const setWs = db.prepare(
    `INSERT INTO workspace_settings (workspace_id, key, value, updated_at) VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(workspace_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  );
  const setGlobal = db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  );

  setWs.run(ws, "flag_onboarding_v2", "true");
  setWs.run(ws, "recommended_setup_version", String(RECOMMENDED_VERSION));
  setWs.run(ws, "months_to_sync", "6");
  setWs.run(ws, "payday_day", "10");
  setWs.run(ws, "monthly_target", "18000");
  setWs.run(ws, "cash_reserve", "30000");
  setWs.run(
    ws,
    "account_owners",
    JSON.stringify({
      [DANA_BANK.account]: DANA,
      [YOAV_BANK.account]: YOAV,
      [DANA_CARD.account]: DANA,
      [YOAV_CARD.account]: YOAV,
    }),
  );
  setWs.run(
    ws,
    "forecast_card_banks",
    JSON.stringify({
      [DANA_CARD.account]: DANA_BANK.account,
      [YOAV_CARD.account]: YOAV_BANK.account,
    }),
  );
  setWs.run(
    ws,
    "household",
    JSON.stringify({
      members: [
        { id: DANA, name: "דנה", role: "me", birthYear: 1988 },
        { id: YOAV, name: "יואב", role: "partner", birthYear: 1986 },
        { id: "noa", name: "נועה", role: "child", birthYear: 2016 },
      ],
      incomeShape: "salaried",
      moneyStyle: "mixed",
      gentleMode: false,
      gentleSuggestionDismissed: false,
      welcomeDismissed: true,
      events: [],
    }),
  );
  setWs.run(
    ws,
    "financial_plan",
    JSON.stringify({
      monthStartDay: 10,
      birthYear: 1988,
      retirementAge: 67,
      emergencyMonths: 6,
      allocation: { equity: 70, bonds: 20, cash: 10 },
      taxDone: {},
      simpleMode: false,
      wheelPaging: false,
      checkin: { lastWeek: null, streak: 0 },
      events: [],
      profile: {
        situation: "family",
        householdSize: 3,
        goal: "save",
        goalNote: "חופשה משפחתית ביפן",
        confidence: "intermediate",
        detail: "standard",
        onboarded: true,
      },
      homeStyle: "classic",
      kids: [
        {
          memberId: "noa",
          stateValue: 18500,
          track: "medium",
          doubling: true,
          extraMonthly: 300,
          returnPct: 5,
          assetIds: [],
        },
      ],
    }),
  );

  if (writeGlobals) {
    setGlobal.run("language", "he");
    setGlobal.run("ai_provider", "none");
    // A new install would be sent to onboarding; the demo household is already set up.
    setGlobal.run("onboarding_step", "complete");
    setGlobal.run("demo_started_on", today);
  }
}
