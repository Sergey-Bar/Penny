"use client";

import { RotateCcw, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { APP_IMPORT_PRESETS } from "@/lib/import/app-presets";
import { MAPPING_FIELDS } from "./import-workbench-api";
import type { ImportWorkbenchState } from "./use-import-workbench";

export function ImportMappingPanel({ workbench }: { workbench: ImportWorkbenchState }) {
  const {
    t,
    parse,
    mapping,
    drafts,
    documentName,
    reparse,
    reset,
    dateOrder,
    setDateOrder,
    signConvention,
    setSignConvention,
    effectiveAccountId,
    setAccountId,
    accounts,
    showNewAccount,
    setShowNewAccount,
    newAccount,
    setNewAccount,
    createAccount,
    appPresetId,
    setAppPresetId,
    applyAppPreset,
    setMapping,
  } = workbench;
  if (!parse || !mapping) return null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/30 px-3 py-2">
        <div className="min-w-0 text-footnote">
          <span className="font-medium">{documentName ?? parse.file.name}</span>
          <span className="ms-2 text-muted-foreground">
            {t("mapping.rows", { count: drafts.length })}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => reparse()}>
            <RotateCcw className="size-3.5" aria-hidden />
            {t("mapping.reapply")}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={reset}>
            {t("mapping.cancel")}
          </Button>
        </div>
      </div>

      <details className="rounded-xl border">
        <summary className="cursor-pointer px-3 py-2 text-footnote font-medium text-muted-foreground">
          {t("mapping.title")}
        </summary>
        <div className="space-y-3 border-t p-3">
          <div className="grid gap-3 sm:grid-cols-3">
            {parse.sheets.length > 1 && (
              <div className="space-y-1.5">
                <Label htmlFor="import-sheet">{t("mapping.sheet")}</Label>
                <select
                  id="import-sheet"
                  value={parse.sheetName}
                  onChange={(event) => reparse({ sheetName: event.target.value, mapping: null })}
                  className="h-9 w-full rounded-md border border-input bg-background px-2 text-footnote"
                >
                  {parse.sheets.map((sheet) => (
                    <option key={sheet.name} value={sheet.name}>
                      {sheet.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="import-header-row">{t("mapping.headerRow")}</Label>
              <Input
                id="import-header-row"
                type="number"
                min={1}
                defaultValue={parse.header.row + 1}
                onBlur={(event) =>
                  reparse({ headerRow: Math.max(0, Number(event.target.value) - 1) })
                }
                className="h-9"
                dir="ltr"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="import-date-order">{t("mapping.dateOrder")}</Label>
              <select
                id="import-date-order"
                value={dateOrder}
                onChange={(event) => setDateOrder(event.target.value as "dmy" | "mdy" | "ymd")}
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-footnote"
              >
                <option value="dmy">{t("mapping.dmy")}</option>
                <option value="mdy">{t("mapping.mdy")}</option>
                <option value="ymd">{t("mapping.ymd")}</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="import-sign">{t("mapping.sign")}</Label>
              <select
                id="import-sign"
                value={signConvention}
                onChange={(event) => setSignConvention(event.target.value as typeof signConvention)}
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-footnote"
              >
                <option value="bankSigned">{t("mapping.bankSigned")}</option>
                <option value="cardPositive">{t("mapping.cardPositive")}</option>
                <option value="cardNegative">{t("mapping.cardNegative")}</option>
                <option value="explicit">{t("mapping.explicit")}</option>
                <option value="unknown">{t("mapping.unknown")}</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="import-account">{t("mapping.account")}</Label>
              <div className="flex gap-1">
                <select
                  id="import-account"
                  value={effectiveAccountId ?? ""}
                  onChange={(event) =>
                    setAccountId(event.target.value ? Number(event.target.value) : null)
                  }
                  className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-footnote"
                >
                  <option value="">{t("mapping.none")}</option>
                  {accounts.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.label}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={t("mapping.createAccount")}
                  onClick={() => setShowNewAccount((value) => !value)}
                >
                  <Plus className="size-3.5" aria-hidden />
                </Button>
              </div>
            </div>
          </div>

          {(accounts.length === 0 || showNewAccount) && (
            <div className="grid gap-2 rounded-lg border border-dashed p-2 sm:grid-cols-4">
              <Input
                aria-label={t("mapping.accountLabel")}
                placeholder={t("mapping.accountLabel")}
                value={newAccount.label}
                onChange={(event) =>
                  setNewAccount((current) => ({ ...current, label: event.target.value }))
                }
                className="h-9"
              />
              <Input
                aria-label={t("mapping.accountNumber")}
                placeholder={t("mapping.accountNumber")}
                value={newAccount.number}
                onChange={(event) =>
                  setNewAccount((current) => ({ ...current, number: event.target.value }))
                }
                className="h-9"
                dir="ltr"
              />
              <select
                aria-label={t("mapping.fields.kind")}
                value={newAccount.kind}
                onChange={(event) =>
                  setNewAccount((current) => ({
                    ...current,
                    kind: event.target.value as "bank" | "card" | "other",
                  }))
                }
                className="h-9 rounded-md border border-input bg-background px-2 text-footnote"
              >
                <option value="bank">{t("kinds.bank")}</option>
                <option value="card">{t("kinds.card")}</option>
                <option value="other">{t("kinds.other")}</option>
              </select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void createAccount()}
              >
                <Plus className="size-3.5" aria-hidden />
                {t("mapping.createAccount")}
              </Button>
            </div>
          )}

          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-muted/30 p-3">
            <div className="min-w-48 flex-1 space-y-1.5">
              <Label htmlFor="import-app-preset">{t("appPreset")}</Label>
              <select
                id="import-app-preset"
                value={appPresetId}
                onChange={(event) => setAppPresetId(event.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-footnote"
              >
                <option value="">{t("appPresetNone")}</option>
                {APP_IMPORT_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!appPresetId}
              onClick={() =>
                applyAppPreset(APP_IMPORT_PRESETS.find((preset) => preset.id === appPresetId)!)
              }
            >
              {t("appPresetApply")}
            </Button>
            <p className="w-full text-caption text-muted-foreground">{t("appPresetHint")}</p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {MAPPING_FIELDS.map((field) => (
              <div key={field.key} className="space-y-1.5">
                <Label htmlFor={`map-${field.key}`}>{t(`mapping.fields.${field.label}`)}</Label>
                <select
                  id={`map-${field.key}`}
                  value={mapping[field.key] == null ? "" : String(mapping[field.key])}
                  onChange={(event) => {
                    const value = event.target.value === "" ? null : Number(event.target.value);
                    setMapping((current) =>
                      current ? { ...current, [field.key]: value } : current,
                    );
                  }}
                  className="h-9 w-full rounded-md border border-input bg-background px-2 text-footnote"
                >
                  <option value="">{t("mapping.none")}</option>
                  {parse.header.cells.map((cell, index) => (
                    <option key={index} value={index}>
                      {cell || `#${index + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <Button type="button" size="sm" onClick={() => reparse({ mapping })}>
              {t("mapping.apply")}
            </Button>
          </div>
        </div>
      </details>
    </div>
  );
}
