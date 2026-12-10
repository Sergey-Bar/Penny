"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { israelToday } from "@/lib/dates";
import { normalizeImportRow } from "@/lib/import/normalize";
import type { ImportDraftRow, NormalizedRow, PreviewRow, SignConvention } from "@/lib/import/types";
import {
  addPreviewSummary,
  emptyPreviewSummary,
  post,
  type AccountDto,
  type PreviewDto,
} from "./import-workbench-api";

export function useImportPreview({
  drafts,
  accounts,
  account,
  dateOrder,
  signConvention,
  parseError,
}: {
  drafts: ImportDraftRow[];
  accounts: AccountDto[];
  account: AccountDto | null;
  dateOrder: "dmy" | "mdy" | "ymd";
  signConvention: SignConvention;
  parseError: (cause: unknown) => void;
}) {
  const [preview, setPreview] = useState<PreviewDto | null>(null);
  const [checking, setChecking] = useState(false);
  const previewSequence = useRef(0);

  const { normalized, localErrors } = useMemo<{
    normalized: NormalizedRow[];
    localErrors: PreviewRow[];
  }>(() => {
    if (!account) return { normalized: [], localErrors: [] };
    const accountsById = new Map(accounts.map((candidate) => [candidate.id, candidate] as const));
    const rows: NormalizedRow[] = [];
    const errors: PreviewRow[] = [];
    for (const row of drafts) {
      if (!row.include) continue;
      const rowAccount = accountsById.get(row.accountId ?? account.id) ?? account;
      const result = normalizeImportRow(
        { ...row, accountId: rowAccount.id },
        {
          dateOrder,
          signConvention,
          accountKind: rowAccount.kind,
          accountId: rowAccount.id,
          accountCurrency: rowAccount.currency,
          today: israelToday(),
          hasCardCoverage: accounts.some((candidate) => candidate.kind === "card"),
          hasTransferPair: false,
        },
      );
      if (result.row) {
        rows.push(result.row);
        continue;
      }
      // A row the normalizer rejects must not look "valid" in the grid just because the server
      // preview never saw it.
      const code = result.reasons.find((reason) =>
        [
          "dateMissing",
          "dateInvalid",
          "amountMissing",
          "amountInvalid",
          "amountZero",
          "amountRange",
        ].includes(reason.code),
      )?.code;
      errors.push({
        rowIndex: row.rowIndex,
        status: "error",
        code: code ?? result.reasons[0]?.code ?? null,
        kind: row.kind === "income" ? "income" : row.kind === "transfer" ? "transfer" : "expense",
        kindSource: "default",
        categoryId: null,
        categorySource: null,
        confidence: 0,
        reasons: result.reasons,
      });
    }
    return { normalized: rows, localErrors: errors };
  }, [drafts, account, accounts, dateOrder, signConvention]);

  useEffect(() => {
    let cancelled = false;
    const request = ++previewSequence.current;
    const isCurrent = () => !cancelled && request === previewSequence.current;
    const runPreview = async () => {
      if (!account || (normalized.length === 0 && localErrors.length === 0)) {
        if (isCurrent()) {
          setPreview(null);
          setChecking(false);
        }
        return;
      }
      if (isCurrent()) setChecking(true);
      try {
        const groups = new Map<number, NormalizedRow[]>();
        for (const row of normalized) {
          const list = groups.get(row.accountId) ?? [];
          list.push(row);
          groups.set(row.accountId, list);
        }
        const rows: PreviewRow[] = [...localErrors];
        const summary = emptyPreviewSummary();
        summary.errors += localErrors.length;
        for (const [groupId, groupRows] of groups) {
          for (let offset = 0; offset < groupRows.length; offset += 5000) {
            const result = await post<PreviewDto>("/api/import/preview", {
              accountId: groupId,
              rows: groupRows.slice(offset, offset + 5000),
            });
            if (!isCurrent()) return;
            rows.push(...result.rows);
            addPreviewSummary(summary, result.summary);
          }
        }
        if (isCurrent()) setPreview({ rows, summary });
      } catch (cause) {
        if (isCurrent()) parseError(cause);
      } finally {
        if (isCurrent()) setChecking(false);
      }
    };
    const timer = setTimeout(() => {
      void runPreview();
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // parseError is stable; the serialized rows make this one dependency for 5000-row grids.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(normalized), JSON.stringify(localErrors), account?.id]);

  const previewMap = useMemo(() => {
    const map = new Map((preview?.rows ?? []).map((row) => [row.rowIndex, row]));
    // Show a local normalization failure immediately, before the debounced server preview.
    for (const error of localErrors) if (!map.has(error.rowIndex)) map.set(error.rowIndex, error);
    return map;
  }, [preview, localErrors]);

  return { preview, setPreview, checking, normalized, localErrors, previewMap };
}
