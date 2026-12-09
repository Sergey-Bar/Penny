"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { FileUp, Upload } from "lucide-react";
import { fetchJSON, importStatement, undoStatementImport } from "@/lib/api";
import { loadPreference, storePreference } from "@/lib/preference-sync";
import {
  buildImportRows,
  detectDateOrder,
  fallbackHeaderRow,
  findHeaderRow,
  guessColumns,
  headerFingerprint,
  type ImportProfile,
  IMPORT_EXTS,
  inferPositiveIsExpense,
  MAX_IMPORT_ROWS,
  readStatementTable,
  scanAmounts,
  type DateOrder,
  type ImportMap,
} from "@/lib/file-import";
import { SettingCard } from "@/components/settings/section-shell";
import { ImportGuide } from "@/components/settings/import-guide";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatementImportAdvanced } from "./statement-import-advanced";
import { StatementImportHistory } from "./statement-import-history";
import { StatementImportPreview } from "./statement-import-preview";
import { MAX_FILE_BYTES } from "./statement-import-shared";

export function StatementImportCard({ defaultAccount = "" }: { defaultAccount?: string }) {
  const t = useTranslations("fileImport");
  const queryClient = useQueryClient();
  const [table, setTable] = useState<string[][]>([]);
  const [headerRow, setHeaderRow] = useState(0);
  const [map, setMap] = useState<ImportMap | null>(null);
  const [dateOrder, setDateOrder] = useState<DateOrder>("dmy");
  const [account, setAccount] = useState(defaultAccount);
  const [positiveIsExpense, setPositiveIsExpense] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const [fileName, setFileName] = useState("");
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);

  // The institution picked in the manual panel names the account, so imports dedupe per bank.
  const appliedDefault = useRef("");
  useEffect(() => {
    if (defaultAccount && defaultAccount !== appliedDefault.current) {
      appliedDefault.current = defaultAccount;
      setAccount(defaultAccount);
    }
  }, [defaultAccount]);

  const header = table[headerRow] ?? [];
  const { rows, skipped } = useMemo(
    () =>
      map
        ? buildImportRows(table.slice(headerRow + 1), map, positiveIsExpense, dateOrder)
        : { rows: [], skipped: 0 },
    [table, headerRow, map, positiveIsExpense, dateOrder],
  );
  const tooMany = rows.length > MAX_IMPORT_ROWS;
  const amountOnly = !!map && map.amount != null && map.debit == null && map.credit == null;
  const mappingIncomplete =
    !!map &&
    (map.date == null ||
      map.description == null ||
      (map.amount == null && map.debit == null && map.credit == null));
  const deferredAccount = useDeferredValue(account.trim());
  // Synced accounts, so a statement lands on the same account as the bank sync and dedupes against it.
  const accounts = useQuery({
    queryKey: ["import-accounts"],
    queryFn: async () =>
      (
        await fetchJSON<{
          accounts?: {
            accountNumber: string;
            label: string | null;
            provider: string;
            currency?: string | null;
          }[];
        }>("/api/transactions/owners")
      ).accounts ?? [],
  });
  const statementCurrency = accounts.data?.find(
    (a) => a.accountNumber === deferredAccount,
  )?.currency;

  const check = useQuery({
    queryKey: ["file-import-check", deferredAccount, rows, statementCurrency],
    queryFn: () =>
      importStatement(
        deferredAccount,
        rows,
        true,
        positiveIsExpense ? "card" : "bank",
        undefined,
        statementCurrency ?? undefined,
      ),
    enabled: !!deferredAccount && rows.length > 0 && !tooMany,
  });

  const range = rows.length
    ? {
        from: rows.reduce((min, r) => (r.date < min ? r.date : min), rows[0].date),
        to: rows.reduce((max, r) => (r.date > max ? r.date : max), rows[0].date),
      }
    : null;
  const expensesTotal = rows.reduce((sum, r) => (r.amount < 0 ? sum - r.amount : sum), 0);

  function reset() {
    setTable([]);
    setMap(null);
    setError(null);
    setInputKey((k) => k + 1);
    setFileName("");
  }

  const save = useMutation({
    mutationFn: () =>
      importStatement(
        account.trim(),
        rows,
        false,
        positiveIsExpense ? "card" : "bank",
        fileName || undefined,
        statementCurrency ?? undefined,
      ),
    onSuccess: (res) => {
      const refresh = () => {
        for (const key of [
          "transactions",
          "summary",
          "home",
          "file-import-check",
          "import-accounts",
          "import-history",
        ])
          void queryClient.invalidateQueries({ queryKey: [key] });
      };
      refresh();
      rememberLayout();
      reset();
      const batchId = res.batchId;
      toast.success(
        res.categorized > 0
          ? t("savedCategorized", {
              added: res.added,
              categorized: res.categorized,
              review: res.needsReview,
            })
          : t("saved", { added: res.added, duplicates: res.duplicates }),
        batchId
          ? {
              action: {
                label: t("undo"),
                onClick: () => void undoStatementImport(batchId).then(refresh),
              },
            }
          : undefined,
      );
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("saveFailed")),
  });

  // Saved column layouts, keyed by the header's fingerprint: a mapping fixed once applies next time.
  const profiles = useQuery({
    queryKey: ["import-profiles"],
    queryFn: async () =>
      ((await loadPreference("import-profiles")) ?? {}) as Record<string, ImportProfile>,
  });
  const [profileApplied, setProfileApplied] = useState(false);

  function applyLayout(parsed: string[][], headerIndex: number, store = profiles.data) {
    const body = parsed.slice(headerIndex + 1);
    const saved = store?.[headerFingerprint(parsed[headerIndex] ?? [])];
    setHeaderRow(headerIndex);
    setProfileApplied(!!saved);
    if (saved) {
      setMap(saved.map);
      setDateOrder(saved.dateOrder);
      setPositiveIsExpense(saved.positiveIsExpense);
      return;
    }
    const guessed = guessColumns(parsed[headerIndex] ?? []);
    setMap(guessed);
    setDateOrder(
      detectDateOrder(guessed.date == null ? [] : body.map((r) => r[guessed.date!] ?? "")),
    );
    setPositiveIsExpense(inferPositiveIsExpense(scanAmounts(body, guessed)));
  }

  function saveProfile(next: Record<string, ImportProfile>) {
    queryClient.setQueryData(["import-profiles"], next);
    void storePreference("import-profiles", next).catch(() => {});
  }

  function rememberLayout() {
    const fp = headerFingerprint(header);
    if (!fp || !map) return;
    saveProfile({ ...profiles.data, [fp]: { map, dateOrder, positiveIsExpense } });
  }

  function forgetLayout() {
    const rest = { ...profiles.data };
    delete rest[headerFingerprint(header)];
    saveProfile(rest);
    applyLayout(table, headerRow, rest);
  }

  function applyTable(parsed: string[][]) {
    const found = findHeaderRow(parsed);
    setTable(parsed);
    applyLayout(parsed, found >= 0 ? found : fallbackHeaderRow(parsed));
  }

  function changeHeaderRow(next: number) {
    applyLayout(table, next);
  }

  async function onFile(file: File | undefined) {
    setError(null);
    if (!file) return;
    setReading(true);
    setTable([]);
    setMap(null);
    setFileName(file.name);
    try {
      if (file.size > MAX_FILE_BYTES) {
        setError(t("tooLarge"));
        return;
      }
      let parsed: string[][];
      try {
        parsed = await readStatementTable(new Uint8Array(await file.arrayBuffer()), file.name);
      } catch (e) {
        const code = e instanceof Error ? e.message : "";
        setError(
          code === "xlsNotSupported"
            ? t("xlsNotSupported")
            : code === "pdf"
              ? t("pdf")
              : t("readFailed"),
        );
        return;
      }
      if (parsed.length === 0) {
        setError(t("emptyFile"));
        return;
      }
      applyTable(parsed);
      setAccount(
        (current) =>
          current ||
          file.name
            .replace(/\.[^.]+$/, "")
            .replace(/[_-]+/g, " ")
            .trim()
            .slice(0, 40),
      );
    } catch {
      setError(t("readFailed"));
    } finally {
      setReading(false);
    }
  }

  const ready = check.data?.ready ?? rows.length;
  const duplicates = check.data?.duplicates ?? 0;
  const hasTable = table.length > 0 && map != null;

  return (
    <SettingCard title={t("title")} description={t("description")}>
      <div className="space-y-4">
        <details className="rounded-xl bg-muted/40 px-3 py-2">
          <summary className="cursor-pointer text-footnote font-medium">{t("guide.title")}</summary>
          <div className="pt-3">
            <ImportGuide />
          </div>
        </details>

        {!hasTable ? (
          <label
            htmlFor="statement-file"
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void onFile(e.dataTransfer.files?.[0]);
            }}
            className={`flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center transition-colors ${
              dragging ? "border-primary bg-primary/5" : "bg-muted/20 hover:bg-muted/40"
            }`}
          >
            <Upload className="size-6 text-muted-foreground" aria-hidden />
            <span className="text-sm font-medium">{reading ? t("reading") : t("dropHere")}</span>
            <span className="text-caption text-muted-foreground">{t("fileHint")}</span>
            <input
              key={inputKey}
              id="statement-file"
              type="file"
              accept={`${IMPORT_EXTS.join(",")},text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`}
              onChange={(e) => void onFile(e.target.files?.[0])}
              className="sr-only"
              disabled={reading}
            />
          </label>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 text-sm">
                <FileUp className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="truncate font-medium" title={fileName}>
                  {fileName || t("noFile")}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="statement-file"
                  className="cursor-pointer text-caption font-medium text-muted-foreground hover:text-foreground"
                >
                  {t("changeFile")}
                </label>
                <input
                  key={inputKey}
                  id="statement-file"
                  type="file"
                  accept={`${IMPORT_EXTS.join(",")},text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`}
                  onChange={(e) => void onFile(e.target.files?.[0])}
                  className="sr-only"
                />
              </div>
            </div>

            <StatementImportPreview rows={rows} range={range} expensesTotal={expensesTotal} />

            <div className="space-y-1.5">
              <Label htmlFor="statement-account">{t("account")}</Label>
              <Input
                id="statement-account"
                list="statement-accounts"
                value={account}
                maxLength={40}
                placeholder={t("accountPlaceholder")}
                onChange={(e) => setAccount(e.target.value)}
              />
              <datalist id="statement-accounts">
                {accounts.data?.map((a) => (
                  <option key={a.accountNumber} value={a.accountNumber}>
                    {a.label || a.provider}
                  </option>
                ))}
              </datalist>
              <p className="text-caption text-muted-foreground">{t("accountHint")}</p>
            </div>

            {amountOnly && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/30 px-3 py-2">
                <span className="text-footnote text-muted-foreground">
                  {positiveIsExpense ? t("signCard") : t("signBank")}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setPositiveIsExpense((v) => !v)}
                >
                  {t("flip")}
                </Button>
              </div>
            )}

            {profileApplied && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/30 px-3 py-2">
                <span className="text-footnote text-muted-foreground">{t("profileApplied")}</span>
                <Button type="button" variant="ghost" size="sm" onClick={forgetLayout}>
                  {t("profileReset")}
                </Button>
              </div>
            )}

            {mappingIncomplete && (
              <p
                className="rounded-xl bg-[color-mix(in_oklch,var(--status-over)_8%,transparent)] px-3 py-2 text-footnote"
                role="status"
              >
                {t("mappingWarning")}
              </p>
            )}

            <StatementImportAdvanced
              map={map!}
              setMap={setMap}
              header={header}
              table={table}
              headerRow={headerRow}
              changeHeaderRow={changeHeaderRow}
              dateOrder={dateOrder}
              setDateOrder={setDateOrder}
            />

            {skipped > 0 && (
              <p className="text-footnote text-muted-foreground">
                {t("skipped", { count: skipped })}
              </p>
            )}

            <p className="text-footnote text-muted-foreground" aria-live="polite">
              {tooMany
                ? t("tooMany", { max: MAX_IMPORT_ROWS })
                : t("summary", { ready, skipped, duplicates })}
            </p>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={reset}>
                {t("cancel")}
              </Button>
              <Button
                disabled={!account.trim() || ready === 0 || tooMany || save.isPending}
                onClick={() => save.mutate()}
              >
                <FileUp className="size-4" aria-hidden />
                {save.isPending ? t("saving") : t("save", { count: ready })}
              </Button>
            </div>
          </>
        )}

        {error && (
          <p className="rounded-xl bg-muted/50 px-3 py-2 text-footnote" role="status">
            {error}
          </p>
        )}

        <StatementImportHistory />
      </div>
    </SettingCard>
  );
}
