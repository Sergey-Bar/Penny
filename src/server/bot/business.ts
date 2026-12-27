import "server-only";

import { getBusinessProfile, getBusinessReport } from "@penny/db";
import { accountantPackage, businessDeadlines, estimateVat } from "../business/vat";
import { requireV3Database } from "../v3/db";
import { israelToday } from "../lib/date-utils";
import { toCsv } from "@/lib/csv";
import { botDate, botMoney, botLocale, esc, txt } from "./format";

export async function vatMessage(workspaceId: number, hide: boolean): Promise<string> {
  const locale = botLocale();
  const estimate = await estimateVat(workspaceId);
  const money = (n: number) => botMoney(n, hide, locale);
  return [
    `<b>${txt(locale, "אומדן מע״מ", "VAT estimate", "Estimation TVA")}</b>`,
    `${botDate(estimate.from, locale)} – ${botDate(estimate.to, locale)}`,
    `${txt(locale, "מע״מ עסקאות", "Output VAT", "TVA collectée")}: ${money(estimate.output.vat)}`,
    `${txt(locale, "מע״מ תשומות", "Input VAT", "TVA en amont")}: ${money(estimate.input.vat)}`,
    `${txt(locale, "לתשלום", "Payable", "Payable")}: ${money(estimate.payable)}`,
    estimate.carryForward > 0
      ? `${txt(locale, "לקיזוז", "Carry forward", "Reporter")}: ${money(estimate.carryForward)}`
      : null,
    `<i>${txt(locale, "שיעור", "Rate", "Tarif")}: ${Math.round(estimate.rate * 100)}% · ${estimate.source.year} · ${esc(estimate.source.checkedAt)}</i>`,
    txt(
      locale,
      "זה אומדן, לא דיווח.",
      "This is an estimate, not a filing.",
      "Il s'agit d'une estimation, pas d'un dossier.",
    ),
  ]
    .filter(Boolean)
    .join("\n");
}

export async function deadlinesMessage(workspaceId: number): Promise<string> {
  const locale = botLocale();
  const deadlines = await businessDeadlines(workspaceId, israelToday(), 120);
  if (!deadlines.length)
    return txt(
      locale,
      "אין מועדי מע״מ או מס ב-120 הימים הקרובים.",
      "No VAT or tax deadline in the next 120 days.",
      "Pas de TVA ni de délai fiscal dans les 120 prochains jours.",
    );
  return [
    `<b>${txt(locale, "מועדים", "Deadlines", "Délais")}</b>`,
    ...deadlines.map(
      (deadline) =>
        `• ${botDate(deadline.date, locale)} · ${esc(deadline.label)} · ${deadline.year} · ${esc(deadline.source)}`,
    ),
  ].join("\n");
}

export async function businessMonthMessage(workspaceId: number, hide: boolean): Promise<string> {
  const locale = botLocale();
  const client = requireV3Database();
  const workspace = String(workspaceId);
  const profile = await getBusinessProfile(client, workspace);
  const today = israelToday();
  const from = `${today.slice(0, 7)}-01`;
  const report = await getBusinessReport(client, workspace, from, today);
  const reserve = Math.round(report.net * (profile.taxReservePct / 100));
  return [
    `<b>${txt(locale, "החודש העסקי", "Business this month", "Affaires ce mois-ci")}</b> · ${today.slice(0, 7)}`,
    `${txt(locale, "הכנסות", "Income", "Revenu")}: ${botMoney(report.income, hide, locale)}`,
    `${txt(locale, "הוצאות", "Expenses", "Dépenses")}: ${botMoney(report.expenses, hide, locale)}`,
    `${txt(locale, "נטו", "Net", "Filet")}: ${botMoney(report.net, hide, locale)}`,
    `${txt(locale, "רזרבה", "Reserve", "Réserver")}: ${botMoney(reserve, hide, locale)}`,
  ].join("\n");
}

export async function accountantFile(
  workspaceId: number,
): Promise<{ buffer: Buffer; filename: string }> {
  const today = israelToday();
  const from = `${today.slice(0, 7)}-01`;
  const pkg = await accountantPackage(workspaceId, from, today);
  const rows: (string | number | null)[][] = [
    ["Business rows"],
    ["date", "description", "account", "category", "kind", "charged", "business", "pct"],
    ...pkg.report.rows.map((row) => [
      row.date,
      row.description,
      row.account,
      row.category,
      row.kind,
      row.charged,
      row.business,
      row.pct,
    ]),
    [],
    ["VAT summary"],
    ["from", pkg.vat.from],
    ["to", pkg.vat.to],
    ["rate", pkg.vat.rate],
    ["year", pkg.vat.source.year],
    ["checkedAt", pkg.vat.source.checkedAt],
    ["outputVat", pkg.vat.output.vat],
    ["inputVat", pkg.vat.input.vat],
    ["payable", pkg.vat.payable],
    ["reserve", pkg.reserve],
    [],
    ["Document manifest"],
    ["id", "name", "kind", "status", "createdAt"],
    ...pkg.documents.map((doc) => [doc.id, doc.name, doc.kind, doc.status, doc.createdAt]),
    [],
    [pkg.note],
  ];
  return {
    buffer: Buffer.from(`\uFEFF${toCsv(rows)}`, "utf8"),
    filename: `penny-accountant-${from}-${today}.csv`,
  };
}
