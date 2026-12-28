import "server-only";

import { buildCoachDigest, type CoachDigest } from "../coach/digest";
import { recordDecision } from "../coach/decisions";
import { setInsightState } from "../db/queries/insight-state";
import { getDb } from "../db";
import { addDaysISO } from "@/lib/insight-lifecycle";
import { israelToday } from "../lib/date-utils";
import { botDate, botMoney, botLocale, esc, txt, type BotLocale, type BotMarkup } from "./format";
import { getHideAmounts } from "./config";

const PREFIX = "i1";

export function insightMarkup(locale: BotLocale): BotMarkup {
  return {
    inline_keyboard: [
      [
        { text: txt(locale, "✅ בוצע", "✅ Done", "✅ Terminé"), callback_data: `${PREFIX}:d:0` },
        {
          text: txt(locale, "😴 שבוע", "😴 Snooze 7d", "😴 Répétition 7j"),
          callback_data: `${PREFIX}:s:0`,
        },
        {
          text: txt(locale, "✖️ הסתר", "✖️ Dismiss", "✖️ Rejeter"),
          callback_data: `${PREFIX}:x:0`,
        },
      ],
    ],
  };
}

export function todayCard(
  digest: CoachDigest,
  hide: boolean,
): { text: string; markup?: BotMarkup } {
  const locale = botLocale();
  const lines = [
    `<b>${txt(locale, "היום", "Today", "Aujourd'hui")}</b> · ${botDate(digest.today, locale)}`,
  ];
  const action = digest.nextAction;
  if (action) {
    lines.push(`\n<b>${esc(action.title)}</b>`);
    lines.push(esc(action.why));
    if (action.evidence[0])
      lines.push(
        `<i>${txt(locale, "מקור", "Source", "Source")}: ${esc(action.evidence[0].formula ?? action.evidence[0].label)}</i>`,
      );
    lines.push(
      `${txt(locale, "ודאות", "Confidence", "Confiance")}: ${Math.round(action.confidence * 100)}%${
        action.impactIls != null ? ` · ${botMoney(action.impactIls, hide, locale)}` : ""
      }`,
    );
  } else {
    lines.push(
      txt(
        locale,
        "\nאין פעולה דחופה. אפשר לנשום.",
        "\nNo urgent action. You can breathe.",
        "Aucune action urgente. Vous pouvez respirer.",
      ),
    );
  }
  lines.push(
    `\n${txt(locale, "Inbox", "Inbox", "Boîte de réception")}: ${digest.inboxCount} · ${txt(locale, "חריגים", "Overdue", "En retard")}: ${digest.overdue.length} · ${txt(locale, "כיסוי", "Coverage", "Couverture")}: ${digest.coverage?.score ?? 0}%`,
  );
  if (digest.agenda.length) {
    lines.push(
      `\n<b>${txt(locale, "השבועות הקרובים", "Next weeks", "Les prochaines semaines")}</b>`,
    );
    for (const event of digest.agenda.slice(0, 3))
      lines.push(`• ${botDate(event.date, locale)} · ${esc(event.title)}`);
  }
  return {
    text: lines.join("\n"),
    markup: action ? insightMarkup(locale) : undefined,
  };
}

export function agendaCard(
  digest: CoachDigest,
  hide = getHideAmounts(),
): { text: string; markup?: BotMarkup } {
  const locale = botLocale();
  if (!digest.agenda.length)
    return {
      text: txt(
        locale,
        "אין אירועים ב-30 הימים הקרובים.",
        "Nothing in the next 30 days.",
        "Rien dans les 30 prochains jours.",
      ),
    };
  const lines = [
    `<b>${txt(locale, "יומן · 30 יום", "Agenda · 30 days", "Ordre du jour · 30 jours")}</b>`,
  ];
  for (const event of digest.agenda.slice(0, 12)) {
    const amount = event.amount != null ? ` · ${botMoney(event.amount, hide, locale)}` : "";
    lines.push(
      `• ${botDate(event.date, locale)} · ${esc(event.title)} · ${esc(event.source)}${amount}`,
    );
  }
  return { text: lines.join("\n"), markup: menuTabs(locale) };
}

export function coverageCard(digest: CoachDigest): { text: string; markup?: BotMarkup } {
  const locale = botLocale();
  const coverage = digest.coverage;
  const lines = [
    `<b>${txt(locale, "כיסוי נתונים", "Data coverage", "Couverture des données")}: ${coverage?.score ?? 0}%</b>`,
  ];
  if (!coverage || coverage.complete) {
    lines.push(
      txt(
        locale,
        "כל הדומיינים מכוסים.",
        "All domains are covered.",
        "Tous les domaines sont couverts.",
      ),
    );
  } else {
    lines.push(
      `${txt(locale, "חסר", "Missing", "Manquant")}: ${coverage.missing.map((item) => esc(item)).join(", ")}`,
    );
    lines.push(
      txt(
        locale,
        "הייבוא הבא שהכי יקדם אתכם נמצא ב-Inbox.",
        "The next import that helps most is in Inbox.",
        "La prochaine importation qui aide le plus est dans la boîte de réception.",
      ),
    );
  }
  return {
    text: lines.join("\n"),
    markup: {
      inline_keyboard: [
        [
          {
            text: txt(locale, "📥 פתח Inbox", "📥 Open Inbox", "📥 Ouvrir la boîte de réception"),
            callback_data: "m:/inbox",
          },
        ],
      ],
    },
  };
}

function menuTabs(locale: BotLocale): BotMarkup {
  return {
    inline_keyboard: [
      [
        { text: txt(locale, "היום", "Today", "Aujourd'hui"), callback_data: "m:/today" },
        { text: txt(locale, "Inbox", "Inbox", "Boîte de réception"), callback_data: "m:/inbox" },
        { text: txt(locale, "יומן", "Agenda", "Ordre du jour"), callback_data: "m:/agenda" },
        { text: txt(locale, "כיסוי", "Coverage", "Couverture"), callback_data: "m:/coverage" },
        { text: txt(locale, "עוד", "More", "Plus"), callback_data: "m:/more" },
      ],
    ],
  };
}

export { menuTabs };

export function moreCard(): { text: string; markup?: BotMarkup } {
  const locale = botLocale();
  const lines = [
    `<b>${txt(locale, "עוד", "More", "Plus")}</b>`,
    "/short · /full · /month · /forecast · /subs · /categorize",
    "/status · /sync · /find <text>",
    "/vat · /deadlines · /business · /accountant",
    txt(
      locale,
      "/ask <שאלה> או פשוט לכתוב שאלה",
      "/ask <question>, or just type a question",
      "/ask <question>, ou tapez simplement une question",
    ),
  ];
  return { text: lines.join("\n"), markup: menuTabs(locale) };
}

export interface InsightCallbackResult {
  text: string;
  markup?: BotMarkup;
  alert?: string;
}

/** The index is always 0: the current next action, rebuilt before it is acted on. */
export async function insightCallback(
  workspaceId: number,
  data: string,
): Promise<InsightCallbackResult | null> {
  const locale = botLocale();
  const [prefix, action, index] = data.split(":");
  if (prefix !== PREFIX) return null;
  if (index !== "0")
    return {
      text: txt(
        locale,
        "פג תוקף. פתחו את היום.",
        "Expired. Open Today.",
        "Expiré. Ouvert aujourd'hui.",
      ),
    };
  const digest = await buildCoachDigest(workspaceId, israelToday());
  if (!digest.nextAction)
    return {
      text: txt(
        locale,
        "אין פעולה פתוחה עכשיו.",
        "There is no open action now.",
        "Il n’y a aucune action ouverte pour le moment.",
      ),
    };
  const key = digest.nextAction.key;
  if (action === "d") {
    getDb()
      .prepare("INSERT OR IGNORE INTO dismissed_suggestions (workspace_id, key) VALUES (?, ?)")
      .run(workspaceId, key);
    await setInsightState(workspaceId, key, "done");
    await recordDecision(workspaceId, {
      insightKey: key,
      action: "done",
      expectedImpact: digest.nextAction.impactIls,
    });
  } else if (action === "s") {
    await setInsightState(workspaceId, key, "snoozed", addDaysISO(israelToday(), 7));
    await recordDecision(workspaceId, {
      insightKey: key,
      action: "snoozed",
      expectedImpact: digest.nextAction.impactIls,
    });
  } else if (action === "x") {
    getDb()
      .prepare("INSERT OR IGNORE INTO dismissed_suggestions (workspace_id, key) VALUES (?, ?)")
      .run(workspaceId, key);
    await setInsightState(workspaceId, key, "dismissed");
    await recordDecision(workspaceId, {
      insightKey: key,
      action: "dismissed",
      expectedImpact: digest.nextAction.impactIls,
    });
  } else {
    return {
      text: txt(
        locale,
        "פג תוקף. פתחו את היום.",
        "Expired. Open Today.",
        "Expiré. Ouvert aujourd'hui.",
      ),
    };
  }
  const next = await buildCoachDigest(workspaceId, israelToday());
  return todayCard(next, getHideAmounts());
}
