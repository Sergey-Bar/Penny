"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  extractDocumentRows,
  extractTextRows,
  fetchJSON,
  importSheet,
  undoSheetImport,
  type SheetRowInput,
} from "@/lib/api";
import { extractedToTable, MAX_TEXT_IMPORT } from "@/lib/text-import";
import {
  buildSheetDrafts,
  emptySheetDraft,
  findSheetHeader,
  guessSheetColumns,
  MAX_SHEET_ROWS,
  needsMapping,
  normalizeSheetRow,
  parseSheetPaste,
  SHEET_CASH_ACCOUNT,
  SHEET_FIELDS,
  SHEET_TEMPLATE_HEADER,
  sheetSummary,
  sheetTemplateCsv,
  type DateOrder,
  type SheetDraft,
  type SheetField,
  type SheetMap,
} from "@/lib/sheet-import";
import { NONE, type SheetContext } from "./sheet-import-types";

export function useSheetImport({ defaultAccount = "" }: { defaultAccount?: string }) {
  const t = useTranslations("sheetImport");
  const queryClient = useQueryClient();
  const [pasteOpen, setPasteOpen] = useState(true);
  const [paste, setPaste] = useState("");
  const [table, setTable] = useState<string[][]>([]);
  const [headerRow, setHeaderRow] = useState(0);
  const [map, setMap] = useState<SheetMap | null>(null);
  const [drafts, setDrafts] = useState<SheetDraft[]>([]);
  const [dateOrder, setDateOrder] = useState<DateOrder>("dmy");
  const [positiveIsExpense, setPositiveIsExpense] = useState(true);
  const [account, setAccount] = useState(defaultAccount);
  const [showMapping, setShowMapping] = useState(false);
  const [showExtra, setShowExtra] = useState(false);
  const [manualInclude, setManualInclude] = useState<Set<number>>(new Set());
  // Rows the user unticked: a duplicate starts unticked, everything else starts ticked.
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [applyDate, setApplyDate] = useState("");
  const [suggestions, setSuggestions] = useState<Map<number, string>>(new Map());
  const [clipboard, setClipboard] = useState(false);
  const appliedDefault = useRef("");

  useEffect(() => {
    // navigator.clipboard needs HTTPS or localhost; a phone over http://<lan-ip>:41234 does not
    // get it, so hide the two clipboard buttons rather than offer a button that always fails.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- capability read once after hydration
    setClipboard(typeof navigator !== "undefined" && !!navigator.clipboard);
  }, []);

  useEffect(() => {
    if (defaultAccount && defaultAccount !== appliedDefault.current) {
      appliedDefault.current = defaultAccount;
      setAccount(defaultAccount);
      setDrafts((ds) => ds.map((d) => (d.account ? d : { ...d, account: defaultAccount })));
    }
  }, [defaultAccount]);

  const context = useQuery({
    queryKey: ["sheet-import-context"],
    queryFn: () => fetchJSON<SheetContext>("/api/import/sheet"),
  });

  const options = useMemo(
    () => ({ dateOrder, positiveIsExpense, defaultAccount: account }),
    [dateOrder, positiveIsExpense, account],
  );
  const parsed = useMemo(() => drafts.map((d) => normalizeSheetRow(d, options)), [drafts, options]);
  const badRows = useMemo(
    () => parsed.flatMap((p, i) => (p.errors.length > 0 ? [i] : [])),
    [parsed],
  );

  // Only clean rows go to the server; map its answer back to the draft index.
  const validIndexes = useMemo(
    () => parsed.flatMap((p, i) => (p.errors.length === 0 ? [i] : [])),
    [parsed],
  );
  const payload = useMemo<SheetRowInput[]>(
    () =>
      validIndexes.map((i) => {
        const v = parsed[i].values;
        return {
          date: v.date,
          description: v.description,
          amount: v.amount,
          kind: v.kind,
          account: v.account,
          category: v.category,
          tags: v.tags,
          owner: v.owner,
          businessSharePct: v.businessSharePct,
          memo: v.memo,
        };
      }),
    [validIndexes, parsed],
  );
  const payloadKey = useMemo(() => JSON.stringify(payload), [payload]);

  const check = useQuery({
    queryKey: ["sheet-import-check", payloadKey],
    queryFn: () => importSheet(JSON.parse(payloadKey) as SheetRowInput[], true),
    enabled: payload.length > 0 && badRows.length === 0,
    staleTime: 30_000,
  });

  const duplicateRows = useMemo(() => {
    const out = new Set<number>();
    for (const row of check.data?.rows ?? []) {
      if (row.status !== "duplicate") continue;
      const draftIndex = validIndexes[row.index];
      if (draftIndex != null) out.add(draftIndex);
    }
    return out;
  }, [check.data, validIndexes]);

  const keptIndexes = useMemo(
    () =>
      drafts.flatMap((_, i) => {
        if (parsed[i].errors.length > 0) return [];
        const duplicate = duplicateRows.has(i);
        if (duplicate) return manualInclude.has(i) ? [i] : [];
        return excluded.has(i) ? [] : [i];
      }),
    [drafts, parsed, duplicateRows, manualInclude, excluded],
  );

  const keptSet = useMemo(() => new Set(keptIndexes), [keptIndexes]);
  const summary = useMemo(
    () => sheetSummary(keptIndexes.map((i) => parsed[i].values)),
    [keptIndexes, parsed],
  );
  const ready = keptIndexes.length;

  function loadTable(rows: string[][]) {
    const found = findSheetHeader(rows);
    const hasHeader = found >= 0;
    const headerIndex = hasHeader ? found : 0;
    const guessed = guessSheetColumns(rows[headerIndex] ?? []);
    const nextMap: SheetMap = hasHeader
      ? guessed
      : {
          ...guessed,
          date: guessed.date ?? 0,
          description: guessed.description ?? 1,
          amount: guessed.amount ?? 2,
        };
    const body = hasHeader ? rows.slice(headerIndex + 1) : rows;
    setTable(rows);
    setHeaderRow(headerIndex);
    setMap(nextMap);
    setDrafts(
      buildSheetDrafts(body, nextMap).map((d) => ({ ...d, account: d.account || account })),
    );
    setManualInclude(new Set());
    setExcluded(new Set());
    setSuggestions(new Map());
    setShowMapping(!hasHeader || needsMapping(nextMap));
    setPasteOpen(false);
  }

  function applyPaste() {
    const rows = parseSheetPaste(paste);
    if (rows.length === 0) {
      toast.error(t("pasteEmpty"));
      return;
    }
    if (rows.length > MAX_SHEET_ROWS + 1) {
      toast.error(t("tooMany", { max: MAX_SHEET_ROWS }));
      return;
    }
    loadTable(rows);
  }

  // Import from any text: a statement, a receipt or an email, read by the user's own AI.
  const [reading, setReading] = useState(false);
  async function readWithAI() {
    if (!paste.trim()) return;
    if (paste.length > MAX_TEXT_IMPORT) {
      toast.error(t("aiTooLong"));
      return;
    }
    setReading(true);
    try {
      const { rows } = await extractTextRows(paste);
      if (rows.length === 0) toast.error(t("aiNoRows"));
      else {
        loadTable(extractedToTable(rows));
        toast.success(t("aiFound", { count: rows.length }));
      }
    } catch (e) {
      const status = (e as { status?: number }).status;
      toast.error(status === 503 ? t("aiNoProvider") : t("aiFailed"));
    } finally {
      setReading(false);
    }
  }

  // A PDF statement (text read on this machine) or a photo of one (vision providers only).
  async function readDocument(file: File) {
    setReading(true);
    try {
      const { rows } = await extractDocumentRows(file);
      if (rows.length === 0) toast.error(t("aiNoRows"));
      else {
        loadTable(extractedToTable(rows));
        toast.success(t("aiFound", { count: rows.length }));
      }
    } catch (e) {
      const status = (e as { status?: number }).status;
      toast.error(
        status === 503
          ? t("aiNoProvider")
          : status === 415
            ? t(file.type.startsWith("image/") ? "docNeedsVision" : "docUnsupported")
            : status === 422
              ? t("docNoText")
              : status === 413
                ? t("aiTooLong")
                : t("aiFailed"),
      );
    } finally {
      setReading(false);
    }
  }

  async function pasteFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        toast.error(t("pasteEmpty"));
        return;
      }
      setPaste(text);
      const rows = parseSheetPaste(text);
      if (rows.length > 0) loadTable(rows);
    } catch {
      toast.error(t("clipboardDenied"));
    }
  }

  function remap(field: SheetField, value: string) {
    if (!map) return;
    const next: SheetMap = { ...map, [field]: value === NONE ? null : Number(value) };
    const body = table.slice(findSheetHeader(table) >= 0 ? headerRow + 1 : 0);
    setMap(next);
    setDrafts(buildSheetDrafts(body, next).map((d) => ({ ...d, account: d.account || account })));
  }

  function patch(index: number, field: keyof SheetDraft, value: string) {
    setDrafts((ds) => ds.map((d, i) => (i === index ? { ...d, [field]: value } : d)));
  }

  function removeRow(index: number) {
    setDrafts((ds) => ds.filter((_, i) => i !== index));
    // Dropping a row shifts every index below it, so per-row ticks start over.
    setManualInclude(new Set());
    setExcluded(new Set());
  }

  function addRow() {
    if (drafts.length >= MAX_SHEET_ROWS) {
      toast.error(t("tooMany", { max: MAX_SHEET_ROWS }));
      return;
    }
    setDrafts((ds) => [
      ...ds,
      emptySheetDraft({ account, date: ds[ds.length - 1]?.date ?? applyDate }),
    ]);
  }

  function focusCell(row: number, field: SheetField | keyof SheetDraft) {
    document.getElementById(`sheet-cell-${row}-${field}`)?.focus();
  }

  function onCellKeyDown(e: ReactKeyboardEvent<HTMLElement>, row: number, field: keyof SheetDraft) {
    if (e.key === "Enter") {
      e.preventDefault();
      focusCell(row + 1, field);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
      e.preventDefault();
      const above = drafts[row - 1]?.[field];
      if (above != null) patch(row, field, above);
    }
  }

  function setAllDates() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(applyDate)) return;
    // ISO is unambiguous, so it survives either date order.
    setDrafts((ds) => ds.map((d) => ({ ...d, date: applyDate })));
  }

  const suggest = useMutation({
    mutationFn: async () => {
      const rows = parsed.flatMap((p, i) =>
        p.errors.length === 0
          ? [{ i, description: p.values.description, kind: p.values.kind }]
          : [],
      );
      const res = await fetchJSON<{ suggestions?: { index: number; name: string }[] }>(
        "/api/import/sheet/suggest",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rows: rows.map(({ description, kind }) => ({ description, kind })),
          }),
        },
      );
      const next = new Map<number, string>();
      for (const s of res.suggestions ?? []) if (rows[s.index]) next.set(rows[s.index].i, s.name);
      return next;
    },
    onSuccess: (next) => {
      setSuggestions(next);
      if (next.size === 0) toast.info(t("suggestNone"));
    },
    onError: () => toast.error(t("suggestFailed")),
  });

  function acceptSuggestions() {
    setDrafts((ds) =>
      ds.map((d, i) => (d.category ? d : { ...d, category: suggestions.get(i) ?? d.category })),
    );
    toast.success(t("suggestApplied", { count: suggestions.size }));
  }

  function downloadTemplate() {
    const blob = new Blob([`\uFEFF${sheetTemplateCsv()}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "penny-sheet-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copyHeader() {
    try {
      await navigator.clipboard.writeText(SHEET_TEMPLATE_HEADER.join("\t"));
      toast.success(t("headerCopied"));
    } catch {
      toast.error(t("clipboardDenied"));
    }
  }

  const save = useMutation({
    mutationFn: () => importSheet(payload, false),
    onSuccess: (res) => {
      const refresh = () => {
        for (const key of [
          "transactions",
          "summary",
          "home",
          "sheet-import-context",
          "sheet-import-check",
          "import-accounts",
          "budget",
        ])
          void queryClient.invalidateQueries({ queryKey: [key] });
      };
      refresh();
      setDrafts([]);
      setTable([]);
      setMap(null);
      setPaste("");
      setPasteOpen(true);
      setManualInclude(new Set());
      setExcluded(new Set());
      setSuggestions(new Map());
      toast.success(
        t("saved", { added: res.added, duplicates: res.duplicates, review: res.needsReview }),
        res.importId
          ? {
              action: {
                label: t("undo"),
                onClick: () => void undoSheetImport(res.importId!).then(refresh),
              },
            }
          : undefined,
      );
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("saveFailed")),
  });

  function reset() {
    setDrafts([]);
    setTable([]);
    setMap(null);
    setPaste("");
    setPasteOpen(true);
    setManualInclude(new Set());
    setExcluded(new Set());
    setSuggestions(new Map());
  }

  const accounts = useMemo(() => context.data?.accounts ?? [], [context.data]);
  const accountOptions = useMemo(() => {
    const set = new Map<string, string>();
    set.set(SHEET_CASH_ACCOUNT, t("accountCash"));
    for (const a of accounts) set.set(a.accountNumber, a.label || a.accountNumber);
    for (const d of drafts) if (d.account && !set.has(d.account)) set.set(d.account, d.account);
    return [...set.entries()];
  }, [accounts, drafts, t]);

  const hasRows = drafts.length > 0;

  return {
    t,
    pasteOpen,
    setPasteOpen,
    paste,
    setPaste,
    table,
    headerRow,
    map,
    drafts,
    setDrafts,
    dateOrder,
    setDateOrder,
    positiveIsExpense,
    setPositiveIsExpense,
    account,
    setAccount,
    showMapping,
    setShowMapping,
    showExtra,
    setShowExtra,
    applyDate,
    setApplyDate,
    suggestions,
    clipboard,
    context,
    parsed,
    badRows,
    duplicateRows,
    keptSet,
    summary,
    ready,
    check,
    reading,
    loadTable,
    applyPaste,
    readWithAI,
    readDocument,
    pasteFromClipboard,
    remap,
    patch,
    removeRow,
    addRow,
    focusCell,
    onCellKeyDown,
    setAllDates,
    suggest,
    acceptSuggestions,
    downloadTemplate,
    copyHeader,
    save,
    reset,
    accounts,
    accountOptions,
    hasRows,
    setManualInclude,
    setExcluded,
    sheetFields: SHEET_FIELDS,
  };
}

export type SheetImportState = ReturnType<typeof useSheetImport>;
