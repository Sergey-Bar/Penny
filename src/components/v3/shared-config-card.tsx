"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Download, FileJson, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/core";
import { israelToday } from "@/lib/dates";

interface SharedConfigChanges {
  mode: "add-only" | "prefer-import";
  checksum: string;
  categories: {
    add: string[];
    update: Array<{ name: string; fields: string[] }>;
    skip: string[];
    conflicts: Array<{ name: string; fields: string[] }>;
  };
  rules: { add: number; skip: number };
  budgets: {
    add: Array<{ category: string; amount: number }>;
    update: Array<{ category: string; from: number; to: number }>;
    skip: number;
  };
  totals: { add: number; update: number; skip: number; conflicts: number };
}

interface AppliedResult {
  changes: SharedConfigChanges;
  applied: {
    categoriesAdded: number;
    categoriesUpdated: number;
    rulesAdded: number;
    budgetsAdded: number;
    budgetsUpdated: number;
  };
}

async function errorText(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error ?? `http_${response.status}`;
  } catch {
    return `http_${response.status}`;
  }
}

/**
 * Shared household configuration: export a checksummed snapshot, paste or load one from a file,
 * preview the merge (dry-run) and apply it. Existing items are kept unless `prefer-import` is
 * chosen; nothing is ever deleted. Only admins and editors can import.
 */
export function V3SharedConfigCard({
  workspaceId,
  canImport,
}: {
  workspaceId: string;
  canImport: boolean;
}) {
  const t = useTranslations("v3SharedConfig");
  const [text, setText] = useState("");
  const [mode, setMode] = useState<"add-only" | "prefer-import">("add-only");
  const [preview, setPreview] = useState<SharedConfigChanges | null>(null);
  const [previewKey, setPreviewKey] = useState("");
  const [applied, setApplied] = useState<AppliedResult["applied"] | null>(null);
  const [busy, setBusy] = useState<"export" | "preview" | "apply" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exportInfo, setExportInfo] = useState<{ categories: number; rules: number } | null>(null);

  const key = `${mode}:${text}`;

  const exportConfig = async () => {
    setBusy("export");
    setError(null);
    try {
      const response = await apiFetch("/api/v3/shared-config", {
        headers: { "x-workspace-id": workspaceId },
        cache: "no-store",
      });
      if (!response.ok) throw new Error(await errorText(response));
      const snapshot = (await response.json()) as {
        categories?: unknown[];
        rules?: unknown[];
        checksum?: string;
      };
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `penny-shared-config-${israelToday()}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setExportInfo({
        categories: snapshot.categories?.length ?? 0,
        rules: snapshot.rules?.length ?? 0,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("exportError"));
    } finally {
      setBusy(null);
    }
  };

  const previewImport = async () => {
    setError(null);
    setApplied(null);
    let snapshot: unknown;
    try {
      snapshot = JSON.parse(text);
    } catch {
      setError(t("invalidJson"));
      return;
    }
    setBusy("preview");
    try {
      const response = await apiFetch("/api/v3/shared-config/preview", {
        method: "POST",
        headers: { "content-type": "application/json", "x-workspace-id": workspaceId },
        body: JSON.stringify({ snapshot, mode }),
      });
      if (!response.ok) throw new Error(await errorText(response));
      setPreview((await response.json()) as SharedConfigChanges);
      setPreviewKey(key);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("previewError"));
    } finally {
      setBusy(null);
    }
  };

  const applyImport = async () => {
    setError(null);
    let snapshot: unknown;
    try {
      snapshot = JSON.parse(text);
    } catch {
      setError(t("invalidJson"));
      return;
    }
    setBusy("apply");
    try {
      const response = await apiFetch("/api/v3/shared-config/apply", {
        method: "POST",
        headers: { "content-type": "application/json", "x-workspace-id": workspaceId },
        body: JSON.stringify({ snapshot, mode }),
      });
      if (!response.ok) throw new Error(await errorText(response));
      const result = (await response.json()) as AppliedResult;
      setApplied(result.applied);
      setPreview(result.changes);
      setPreviewKey(key);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("applyError"));
    } finally {
      setBusy(null);
    }
  };

  const stalePreview = preview !== null && previewKey !== key;

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Download className="size-5 text-muted-foreground" aria-hidden />
          {t("exportTitle")}
        </h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t("exportHint")}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={() => void exportConfig()} disabled={busy !== null}>
            {busy === "export" ? t("exporting") : t("exportButton")}
          </Button>
          {exportInfo ? (
            <span role="status" className="text-sm text-muted-foreground">
              {t("exported", {
                categories: exportInfo.categories,
                rules: exportInfo.rules,
              })}
            </span>
          ) : null}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Upload className="size-5 text-muted-foreground" aria-hidden />
          {t("importTitle")}
        </h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t("importHint")}</p>

        {!canImport ? (
          <p className="mt-3 text-sm text-muted-foreground">{t("viewerOnly")}</p>
        ) : (
          <>
            <label className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <FileJson className="size-4 text-muted-foreground" aria-hidden />
              <span className="text-muted-foreground">{t("fileLabel")}</span>
              <input
                type="file"
                accept="application/json,.json"
                className="text-sm"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  void file.text().then((content) => {
                    setText(content);
                    setPreview(null);
                    setApplied(null);
                  });
                }}
              />
            </label>
            <label className="mt-3 grid gap-1 text-sm">
              <span className="text-muted-foreground">{t("pasteLabel")}</span>
              <textarea
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setPreview(null);
                  setApplied(null);
                }}
                rows={7}
                dir="ltr"
                spellCheck={false}
                placeholder={t("pastePlaceholder")}
                className="w-full rounded-xl border border-border bg-background p-3 font-mono text-xs"
              />
            </label>
            <label className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">{t("modeLabel")}</span>
              <select
                value={mode}
                onChange={(event) => {
                  setMode(event.target.value as "add-only" | "prefer-import");
                  setPreview(null);
                  setApplied(null);
                }}
                className="min-h-10 rounded-xl border border-border bg-background px-3 py-1.5 text-sm"
              >
                <option value="add-only">{t("modeAddOnly")}</option>
                <option value="prefer-import">{t("modePreferImport")}</option>
              </select>
            </label>
            <p className="mt-1 text-xs text-muted-foreground">{t("modeHint")}</p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                onClick={() => void previewImport()}
                disabled={!text.trim() || busy !== null}
              >
                {busy === "preview" ? t("previewing") : t("previewButton")}
              </Button>
              <Button
                onClick={() => void applyImport()}
                disabled={!preview || !previewKey || stalePreview || busy !== null}
              >
                {busy === "apply" ? t("applying") : t("applyButton")}
              </Button>
              {stalePreview ? (
                <span className="text-xs text-muted-foreground">{t("stalePreview")}</span>
              ) : null}
            </div>
          </>
        )}

        {error ? (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {t("errorPrefix")}: {error}
          </p>
        ) : null}
        {applied ? (
          <p role="status" className="mt-3 text-sm">
            {t("appliedMessage", {
              categories: applied.categoriesAdded + applied.categoriesUpdated,
              rules: applied.rulesAdded,
              budgets: applied.budgetsAdded + applied.budgetsUpdated,
            })}
          </p>
        ) : null}

        {preview ? (
          <div className="mt-4 rounded-xl border border-border bg-background/50 p-3 text-sm">
            <h3 className="font-medium">{t("previewTitle")}</h3>
            <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
              <PreviewCount label={t("totalsAdd")} value={preview.totals.add} />
              <PreviewCount label={t("totalsUpdate")} value={preview.totals.update} />
              <PreviewCount label={t("totalsSkip")} value={preview.totals.skip} />
              <PreviewCount label={t("totalsConflicts")} value={preview.totals.conflicts} />
            </dl>
            {preview.categories.add.length > 0 ? (
              <Detail
                line={t("categoriesToAdd", {
                  names: preview.categories.add.slice(0, 12).join(", "),
                })}
              />
            ) : null}
            {preview.categories.update.length > 0 ? (
              <Detail
                line={t("categoriesToUpdate", {
                  names: preview.categories.update
                    .slice(0, 12)
                    .map((row) => row.name)
                    .join(", "),
                })}
              />
            ) : null}
            {preview.categories.conflicts.length > 0 ? (
              <ul className="mt-2 space-y-1 text-destructive">
                {preview.categories.conflicts.slice(0, 12).map((conflict) => (
                  <li key={conflict.name} dir="auto">
                    {t("conflictLine", {
                      name: conflict.name,
                      fields: conflict.fields.join(", "),
                    })}
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="mt-2 text-xs text-muted-foreground">
              {t("rulesAndBudgets", {
                rules: preview.rules.add,
                budgets: preview.budgets.add.length + preview.budgets.update.length,
              })}
            </p>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function PreviewCount({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function Detail({ line }: { line: string }) {
  return <p className="mt-2 text-xs text-muted-foreground">{line}</p>;
}
