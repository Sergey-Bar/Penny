"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { createV3ManualTransaction, getV3Accounts, type V3Account } from "@/lib/api/v3";
import { parseAmount } from "@/lib/quick-add";
import { Button } from "@/components/ui/button";

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += char;
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      row.push(field);
      field = "";
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
    } else field += char;
  }
  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  return rows;
}

function normalizeDate(raw: string): string | null {
  const value = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  let match = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(value);
  if (match) {
    const [, first, second, year] = match;
    const day = Number(first);
    const month = Number(second);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31)
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  match = /^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/.exec(value);
  if (match) {
    const [, year, month, day] = match;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  return null;
}

interface ParsedRow {
  date: string;
  description: string;
  amount: string;
  kind: "expense" | "income";
}

function parseRows(text: string): { rows: ParsedRow[]; skipped: number } {
  const table = parseCsv(text);
  if (table.length === 0) return { rows: [], skipped: 0 };
  const header = table[0].map((cell) => cell.trim().toLowerCase());
  const hasHeader = header.some((cell) => cell === "date" || cell === "תאריך" || cell === "дата");
  const index = (names: string[], fallback: number) => {
    const found = header.findIndex((cell) => names.includes(cell));
    return found >= 0 ? found : fallback;
  };
  const dateIndex = index(["date", "תאריך", "дата"], 0);
  const descriptionIndex = index(["description", "תיאור", "описание", "memo"], 1);
  const amountIndex = index(["amount", "סכום", "сумма"], 2);
  const kindIndex = index(["kind", "type", "סוג", "тип"], 3);
  const body = hasHeader ? table.slice(1) : table;
  const rows: ParsedRow[] = [];
  let skipped = 0;
  for (const line of body) {
    const date = normalizeDate(line[dateIndex] ?? "");
    const description = (line[descriptionIndex] ?? "").trim().slice(0, 500);
    const parsed = parseAmount(line[amountIndex] ?? "");
    const rawKind = (line[kindIndex] ?? "").trim().toLowerCase();
    if (!date || !description || parsed === null || parsed === 0) {
      skipped += 1;
      continue;
    }
    const kind: "expense" | "income" =
      rawKind === "income" || rawKind === "הכנסה" || rawKind === "доход" ? "income" : "expense";
    const absolute = Math.abs(parsed);
    if (!/^\d+(?:\.\d{1,2})?$/.test(String(absolute)) || absolute > 10_000_000) {
      skipped += 1;
      continue;
    }
    rows.push({ date, description, amount: String(absolute), kind });
  }
  return { rows, skipped };
}

export function CsvImport() {
  const t = useTranslations("v3Import");
  const qc = useQueryClient();
  const accounts = useQuery({ queryKey: ["v3-accounts"], queryFn: getV3Accounts });
  const [accountNumber, setAccountNumber] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<{ rows: ParsedRow[]; skipped: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const selectedAccount: V3Account | undefined = useMemo(
    () => accounts.data?.find((account) => account.number === accountNumber) ?? accounts.data?.[0],
    [accounts.data, accountNumber],
  );
  const selected = accountNumber || selectedAccount?.number || "";

  async function chooseFile(next: File | null) {
    setFile(next);
    setMessage(null);
    setParsed(null);
    if (!next) return;
    try {
      const text = await next.text();
      setParsed(parseRows(text));
    } catch {
      setMessage({ kind: "error", text: t("failed") });
    }
  }

  async function run() {
    if (!parsed || !selected || busy) return;
    setBusy(true);
    setMessage(null);
    let ok = 0;
    let failed = false;
    setProgress({ done: 0, total: parsed.rows.length });
    for (const row of parsed.rows) {
      try {
        await createV3ManualTransaction({
          accountNumber: selected,
          date: row.date,
          description: row.description,
          amount: row.amount,
          kind: row.kind,
          categoryId: null,
        });
        ok += 1;
      } catch {
        failed = true;
        break;
      } finally {
        setProgress((current) => ({ ...current, done: ok }));
      }
    }
    setBusy(false);
    if (failed) {
      setMessage({
        kind: "error",
        text: `${t("failed")} (${ok}/${parsed.rows.length})`,
      });
    } else {
      setMessage({
        kind: "ok",
        text: t("result", { ok, skipped: parsed.skipped }),
      });
      toast.success(t("result", { ok, skipped: parsed.skipped }));
      void qc.invalidateQueries({ queryKey: ["v3-accounts"] });
      void qc.invalidateQueries({ queryKey: ["control-tower"] });
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <div>
        <h2 className="text-lg font-semibold">{t("csvTitle")}</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t("csvHint")}</p>
      </div>
      {accounts.data && accounts.data.length === 0 ? (
        <p className="rounded-xl border border-status-heads-up/40 bg-status-heads-up/10 p-3 text-sm">
          {t("noAccount")}{" "}
          <a href="/v3/money" className="font-medium text-primary hover:underline">
            {t("openMoney")}
          </a>
        </p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              <span className="text-muted-foreground">{t("account")}</span>
              <select
                value={selected}
                onChange={(event) => setAccountNumber(event.target.value)}
                disabled={!accounts.data?.length || busy}
                className="h-11 rounded-xl border border-input bg-background px-3"
              >
                {(accounts.data ?? []).map((account) => (
                  <option key={account.id} value={account.number}>
                    {account.label} ({account.currency})
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              <span className="text-muted-foreground">{t("chooseFile")}</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => void chooseFile(event.target.files?.[0] ?? null)}
                disabled={busy}
                className="min-h-11 rounded-xl border border-input bg-background px-3 py-2 text-sm"
              />
            </label>
          </div>
          {file && parsed ? (
            <p className="text-xs text-muted-foreground">
              {t("preview", { rows: parsed.rows.length, skipped: parsed.skipped })}
            </p>
          ) : null}
          {busy ? (
            <p className="text-sm" role="status">
              {t("importingProgress", { done: progress.done, total: progress.total })}
            </p>
          ) : null}
          <Button
            type="button"
            onClick={() => void run()}
            disabled={busy || !parsed || parsed.rows.length === 0 || !selected}
          >
            {busy ? t("importing") : t("importButton")}
          </Button>
        </>
      )}
      {message ? (
        <p
          role={message.kind === "error" ? "alert" : "status"}
          className={
            message.kind === "error"
              ? "rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              : "rounded-xl border border-status-on-track/40 bg-status-on-track/10 px-3 py-2 text-sm"
          }
        >
          {message.text}
        </p>
      ) : null}
    </section>
  );
}
