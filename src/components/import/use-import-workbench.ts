"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { randomId } from "@/lib/random-id";
import { clearDefaultAccountStamp, statementBalanceAccount } from "@/lib/import/draft";
import { emptyImportMapping } from "@/lib/import/profile";
import { appPresetMapping, type AppImportPreset } from "@/lib/import/app-presets";
import type {
  ImportDraftRow,
  ImportMapping,
  NormalizedRow,
  SignConvention,
} from "@/lib/import/types";
import {
  loadAll,
  post,
  requestJson,
  type AccountDto,
  type BatchDto,
  type CategoryDto,
  type ParseDto,
  type PendingDto,
} from "./import-workbench-api";
import { useImportPreview } from "./use-import-preview";

export interface SavedImport {
  batchId: number;
  added: number;
  duplicates: number;
  groupId: string | null;
}

export function useImportWorkbench({ defaultAccountLabel }: { defaultAccountLabel?: string }) {
  const t = useTranslations("importV2");
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [pasteText, setPasteText] = useState("");
  const [sourceText, setSourceText] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState<string | null>(null);
  const [documentName, setDocumentName] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [parse, setParse] = useState<ParseDto | null>(null);
  const [drafts, setDrafts] = useState<ImportDraftRow[]>([]);
  const [mapping, setMapping] = useState<ImportMapping | null>(null);
  const [appPresetId, setAppPresetId] = useState("");
  const [dateOrder, setDateOrder] = useState<"dmy" | "mdy" | "ymd">("dmy");
  const [signConvention, setSignConvention] = useState<SignConvention>("bankSigned");
  const [accountId, setAccountId] = useState<number | null>(null);
  const [includePossible, setIncludePossible] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alreadyImported, setAlreadyImported] = useState<number | null>(null);
  const [saved, setSaved] = useState<SavedImport | null>(null);
  const [newAccount, setNewAccount] = useState<{
    label: string;
    number: string;
    kind: "bank" | "card" | "other";
  }>({ label: defaultAccountLabel ?? "", number: "", kind: "bank" });
  const [pendingSave, setPendingSave] = useState<{
    groupId: string | null;
    token: string;
    fingerprint: string;
  } | null>(null);
  const [showNewAccount, setShowNewAccount] = useState(false);
  const parseSequence = useRef(0);

  const accountsQuery = useQuery({
    queryKey: ["import-v2-accounts"],
    queryFn: () => requestJson<{ accounts: AccountDto[] }>("/api/import/accounts"),
  });
  const metaQuery = useQuery({
    queryKey: ["import-v2-meta"],
    queryFn: () =>
      requestJson<{
        accounts: { accountNumber: string; label: string | null }[];
        categories: CategoryDto[];
        members: { id: string }[];
      }>("/api/import/sheet"),
  });
  const historyQuery = useQuery({
    queryKey: ["import-v2-batches"],
    queryFn: () => requestJson<{ batches: BatchDto[] }>("/api/import/batches"),
  });
  const pendingQuery = useQuery({
    queryKey: ["import-v2-pending"],
    queryFn: () => requestJson<{ files: PendingDto[] }>("/api/import/pending"),
  });

  const accounts = useMemo(() => accountsQuery.data?.accounts ?? [], [accountsQuery.data]);
  const categories = useMemo(() => metaQuery.data?.categories ?? [], [metaQuery.data]);
  const effectiveAccountId =
    accountId ??
    parse?.account?.id ??
    (defaultAccountLabel
      ? accounts.find(
          (candidate) => candidate.label.toLowerCase() === defaultAccountLabel.toLowerCase(),
        )?.id
      : undefined) ??
    accounts[0]?.id ??
    null;
  const account = accounts.find((candidate) => candidate.id === effectiveAccountId) ?? null;

  const parseError = useCallback(
    (cause: unknown) => {
      const code = (cause as { code?: string } | null)?.code;
      let label: string | null = null;
      if (code) {
        try {
          label = t(`errors.${code}`);
        } catch {
          label = code;
        }
      }
      setError(label || (cause instanceof Error ? cause.message : t("errors.generic")));
    },
    [t],
  );

  const { preview, setPreview, checking, normalized, localErrors, previewMap } = useImportPreview({
    drafts,
    accounts,
    account,
    dateOrder,
    signConvention,
    parseError,
  });

  const applyParse = useCallback(
    async (result: ParseDto, pending: number | null, isCurrent: () => boolean) => {
      const allDrafts = clearDefaultAccountStamp(await loadAll(result), result.account?.id);
      if (!isCurrent()) return;
      setParse(result);
      setMapping(result.mapping);
      setDateOrder(result.dateOrder);
      setSignConvention(result.signConvention);
      setPendingId(pending);
      setDrafts(allDrafts);
      setPreview(null);
      setAlreadyImported(null);
      if (result.accountHint) {
        setNewAccount((current) =>
          current.label
            ? current
            : { label: result.accountHint!.label, number: "", kind: result.accountHint!.kind },
        );
      }
      setAccountId((current) => current ?? result.account?.id ?? null);
    },
    [setPreview],
  );

  const parseSource = useCallback(
    async (
      source: { file?: File; text?: string; name?: string; pending?: number; displayName?: string },
      options: Record<string, unknown> = {},
    ) => {
      const request = ++parseSequence.current;
      const isCurrent = () => request === parseSequence.current;
      setParsing(true);
      setError(null);
      try {
        if (source.pending != null) {
          setSourceText(null);
          setSourceName(null);
          setDocumentName(null);
          const result = await post<ParseDto>(`/api/import/pending/${source.pending}`, {
            action: "open",
            ...options,
          });
          if (!isCurrent()) return;
          await applyParse(result, source.pending, isCurrent);
        } else if (source.file) {
          setSourceText(null);
          setSourceName(null);
          setDocumentName(null);
          const form = new FormData();
          form.append("file", source.file);
          form.append("options", JSON.stringify({ limit: 1000, ...options }));
          const result = await requestJson<ParseDto>("/api/import/parse", {
            method: "POST",
            body: form,
          });
          if (!isCurrent()) return;
          await applyParse(result, null, isCurrent);
        } else if (source.text) {
          setSourceText(source.text);
          setSourceName(source.name ?? source.displayName ?? "הודבק.csv");
          setDocumentName(source.displayName ?? null);
          const virtual = new File([source.text], source.name ?? "הודבק.csv", {
            type: "text/plain",
          });
          const form = new FormData();
          form.append("file", virtual);
          form.append("options", JSON.stringify({ limit: 1000, ...options }));
          const result = await requestJson<ParseDto>("/api/import/parse", {
            method: "POST",
            body: form,
          });
          if (!isCurrent()) return;
          await applyParse(result, null, isCurrent);
        }
      } catch (cause) {
        if (isCurrent()) parseError(cause);
      } finally {
        if (isCurrent()) setParsing(false);
      }
    },
    [applyParse, parseError],
  );

  const importDocument = async (file: File) => {
    setParsing(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const document = await requestJson<{
        rows: { date: string; description: string; amount: number }[];
      }>("/api/import/document", { method: "POST", body: form });
      if (!document.rows || document.rows.length === 0)
        throw Object.assign(new Error("no rows"), { code: "noRows" });
      const lines = [
        "date\tdescription\tamount",
        ...document.rows.map(
          (row) => `${row.date}\t${row.description.replace(/\t/g, " ")}\t${row.amount}`,
        ),
      ];
      await parseSource({
        text: lines.join("\n"),
        name: file.name.replace(/\.[^.]+$/, ".csv"),
        displayName: file.name,
      });
    } catch (cause) {
      parseError(cause);
    } finally {
      setParsing(false);
    }
  };

  /** Apply a known app export: map its columns, date order and sign, then re-parse. */
  const applyAppPreset = (preset: AppImportPreset) => {
    const next = appPresetMapping(
      preset,
      parse?.header.cells ?? [],
      mapping ?? emptyImportMapping(),
    );
    reparse(next);
  };

  const reparse = (patch: Record<string, unknown> = {}) => {
    const options = {
      sheetName: parse?.sheetName ?? undefined,
      headerRow: parse?.header.row ?? undefined,
      mapping: mapping ?? undefined,
      dateOrder,
      signConvention,
      accountId,
      ...patch,
    };
    if (file) void parseSource({ file }, options);
    else if (pendingId != null) void parseSource({ pending: pendingId }, options);
    else if (sourceText)
      void parseSource(
        {
          text: sourceText,
          name: sourceName ?? undefined,
          displayName: documentName ?? undefined,
        },
        options,
      );
    else if (pasteText) void parseSource({ text: pasteText }, options);
  };

  const updateRow = (index: number, patch: Partial<ImportDraftRow>) =>
    setDrafts((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const removeRow = (index: number) =>
    setDrafts((current) => current.filter((_, i) => i !== index));

  const createAccount = async () => {
    if (!newAccount.label.trim()) return;
    try {
      const result = await post<{ account: AccountDto }>("/api/import/accounts", {
        action: "create",
        provider: "file",
        kind: newAccount.kind,
        label: newAccount.label.trim(),
        number: newAccount.number.trim() || undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ["import-v2-accounts"] });
      setAccountId(result.account.id);
      setNewAccount({ label: "", number: "", kind: "bank" });
      setShowNewAccount(false);
    } catch (cause) {
      parseError(cause);
    }
  };

  const doSave = async (force = false) => {
    if (!account || normalized.length === 0) return;
    setSaving(true);
    setError(null);
    // The balance destination depends on the selected account, so it is part of the retry
    // fingerprint. Otherwise changing the selector could send one statement balance to two accounts.
    const balanceAccountId = statementBalanceAccount(
      parse?.balance,
      parse?.header.row ?? 0,
      drafts.map((draft) => ({
        rowIndex: draft.rowIndex,
        accountId: draft.accountId ?? account.id,
      })),
    );
    const fingerprint = JSON.stringify({
      rows: normalized,
      includePossible,
      balanceAccountId,
      balance: balanceAccountId != null ? parse?.balance : null,
    });
    if (pendingSave && pendingSave.fingerprint !== fingerprint) {
      parseError(new Error(t("partialEditBlocked")));
      setSaving(false);
      return;
    }
    try {
      const chunkSize = 5000;
      const groups = new Map<number, NormalizedRow[]>();
      for (const row of normalized) {
        const list = groups.get(row.accountId) ?? [];
        list.push(row);
        groups.set(row.accountId, list);
      }
      const needsGroup = normalized.length > chunkSize || groups.size > 1;
      const groupId = pendingSave?.groupId ?? (needsGroup ? `g_${randomId()}` : null);
      const token = pendingSave?.token ?? randomId();
      // Keep the same token and group across a retry so already-committed chunks replay instead
      // of becoming a second batch.
      setPendingSave({ groupId, token, fingerprint });
      let firstBatch = 0;
      let added = 0;
      let duplicates = 0;
      let chunkIndex = 0;
      for (const [targetAccountId, groupRows] of groups) {
        for (let offset = 0; offset < groupRows.length; offset += chunkSize) {
          const chunk = groupRows.slice(offset, offset + chunkSize);
          const result = await post<{ batchId: number; added: number; duplicates: number }>(
            "/api/import/save",
            {
              accountId: targetAccountId,
              origin: pendingId != null ? "folder" : pasteText ? "paste" : "upload",
              rows: chunk,
              fileName: parse?.file.name ?? file?.name ?? null,
              fileSha256: offset === 0 ? (parse?.file.sha256 ?? null) : null,
              fileSize: parse?.file.size ?? file?.size ?? null,
              sourceFormat: parse?.format ?? null,
              balance:
                offset === 0 && balanceAccountId != null && targetAccountId === balanceAccountId
                  ? parse?.balance
                  : null,
              mapping,
              header: parse?.header.cells,
              parseId: null,
              pendingId: null,
              clientToken: `${token}-${targetAccountId}-${offset / chunkSize}`,
              groupId,
              chunkIndex,
              includePossible,
              force,
            },
          );
          chunkIndex++;
          if (firstBatch === 0) firstBatch = result.batchId;
          added += result.added;
          duplicates += result.duplicates;
        }
      }
      // A fully successful save finishes the pending file once, after every account/chunk.
      if (pendingId != null) {
        await post(`/api/import/pending/${pendingId}`, { action: "finish" });
      }
      const result = { batchId: firstBatch, added, duplicates };
      for (const key of [
        "transactions",
        "summary",
        "home",
        "import-v2-batches",
        "import-v2-pending",
        "import-v2-accounts",
      ])
        void queryClient.invalidateQueries({ queryKey: [key] });
      setSaved({ ...result, groupId });
      setParse(null);
      setDrafts([]);
      setFile(null);
      setPasteText("");
      setSourceText(null);
      setSourceName(null);
      setDocumentName(null);
      setPendingId(null);
      setPreview(null);
      setPendingSave(null);
      toast.success(t("savedToast", { added: result.added, duplicates: result.duplicates }));
    } catch (cause) {
      const coded = cause as { code?: string; batchId?: number };
      if (coded.code === "alreadyImported" && coded.batchId) setAlreadyImported(coded.batchId);
      else parseError(cause);
    } finally {
      setSaving(false);
    }
  };

  const undo = async (batchId: number, groupId?: string | null) => {
    try {
      const result = groupId
        ? await requestJson<{ removed: number; balanceWarning?: string | null }>(
            `/api/import/group/${encodeURIComponent(groupId)}?confirm=1`,
            { method: "DELETE" },
          )
        : await requestJson<{ removed: number; balanceWarning?: string | null }>(
            `/api/import/batch/${batchId}?confirm=1`,
            { method: "DELETE" },
          );
      toast.success(t("undoneToast", { count: result.removed }));
      if (result.balanceWarning) toast.warning(t("balanceKept"));
      for (const key of ["transactions", "summary", "home", "import-v2-batches"])
        void queryClient.invalidateQueries({ queryKey: [key] });
      setSaved(null);
    } catch (cause) {
      parseError(cause);
    }
  };

  const reason = (code?: string) => {
    if (!code) return "";
    try {
      return t(`reasons.${code}`);
    } catch {
      return code;
    }
  };

  const warnings = [
    ...(parse?.warnings ?? []).map((warning) => reason(warning.code)),
    ...(alreadyImported ? [t("alreadyImported")] : []),
  ].filter(Boolean);

  const reset = () => {
    setParse(null);
    setDrafts([]);
    setPreview(null);
    setFile(null);
    setPasteText("");
    setSourceText(null);
    setSourceName(null);
    setDocumentName(null);
    setPendingId(null);
    setPendingSave(null);
  };

  return {
    t,
    queryClient,
    file,
    setFile,
    pasteText,
    setPasteText,
    sourceText,
    sourceName,
    documentName,
    pendingId,
    parse,
    setParse,
    drafts,
    setDrafts,
    mapping,
    setMapping,
    appPresetId,
    setAppPresetId,
    dateOrder,
    setDateOrder,
    signConvention,
    setSignConvention,
    accountId,
    setAccountId,
    includePossible,
    setIncludePossible,
    parsing,
    saving,
    error,
    setError,
    alreadyImported,
    setAlreadyImported,
    saved,
    setSaved,
    newAccount,
    setNewAccount,
    pendingSave,
    setPendingSave,
    showNewAccount,
    setShowNewAccount,
    accountsQuery,
    metaQuery,
    historyQuery,
    pendingQuery,
    accounts,
    categories,
    effectiveAccountId,
    account,
    parseError,
    parseSource,
    importDocument,
    applyAppPreset,
    reparse,
    preview,
    setPreview,
    checking,
    normalized,
    localErrors,
    previewMap,
    updateRow,
    removeRow,
    createAccount,
    doSave,
    undo,
    reason,
    warnings,
    reset,
    defaultAccountLabel,
  };
}

export type ImportWorkbenchState = ReturnType<typeof useImportWorkbench>;
