"use client";

import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Archive, Download, RotateCcw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api/core";

interface BackupSummary {
  fileName: string;
  sizeBytes: number;
  createdAt: string;
}

function dateLocale(locale: string): string {
  if (locale === "he") return "he-IL";
  if (locale === "ru") return "ru-RU";
  if (locale === "fr") return "fr-FR";
  return "en-GB";
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string; code?: string };
    return String(body.error ?? body.code ?? `http_${response.status}`);
  } catch {
    return `http_${response.status}`;
  }
}

export function V3DataBackupCard({
  workspaceId,
  lockEnabled,
}: {
  workspaceId: string;
  lockEnabled: boolean;
}) {
  const t = useTranslations("v3Data");
  const locale = useLocale();
  const router = useRouter();
  const [passphrase, setPassphrase] = useState("");
  const [secret, setSecret] = useState("");
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restorePassphrase, setRestorePassphrase] = useState("");
  const [restoreSecret, setRestoreSecret] = useState("");
  const [confirm, setConfirm] = useState("");
  const [restoring, setRestoring] = useState(false);

  const dateFormat = new Intl.DateTimeFormat(dateLocale(locale), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jerusalem",
  });

  const errorText = useCallback(
    (code: string): string => {
      if (code === "weak_passphrase") return t("backupWeakPassphrase");
      if (code === "wrong") return t("lockErrorWrong");
      if (code === "wait") return t("lockErrorWait");
      if (code === "backup_unavailable") return t("backupUnavailable");
      if (code === "bad_passphrase") return t("restoreBadPassphrase");
      if (code === "invalid_backup" || code === "backup_missing") return t("restoreInvalidBackup");
      if (code === "confirm_required") return t("restoreConfirmMismatch");
      if (code === "backup_file_required" || code === "backup_too_large")
        return t("restoreFileRequired");
      if (code.startsWith("lockError_") || code === "selected_lock" || code === "failed") {
        return t("lockErrorFailed");
      }
      return t("backupFailed");
    },
    [t],
  );

  const backupsQuery = useQuery({
    queryKey: ["v3-backup-list", workspaceId],
    queryFn: async (): Promise<BackupSummary[]> => {
      const response = await apiFetch("/api/v3/backup", {
        headers: { "x-workspace-id": workspaceId },
        cache: "no-store",
      });
      if (!response.ok) throw new Error(await readError(response));
      const data = (await response.json()) as { backups?: BackupSummary[] };
      return data.backups ?? [];
    },
  });

  const backups = backupsQuery.data ?? null;
  const loading = backupsQuery.isPending;

  async function createBackup(event: React.FormEvent) {
    event.preventDefault();
    setCreating(true);
    setMessage(null);
    try {
      const response = await apiFetch("/api/v3/backup", {
        method: "POST",
        headers: { "content-type": "application/json", "x-workspace-id": workspaceId },
        body: JSON.stringify({ passphrase, secret }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const disposition = response.headers.get("content-disposition") ?? "";
      const match = /filename="([^"]+)"/.exec(disposition);
      const fileName = match?.[1] ?? "penny-v3-backup.pennyv3";
      const blob = await response.blob();
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(href);
      setPassphrase("");
      setSecret("");
      setMessage({ kind: "ok", text: t("backupDownloaded") });
      await backupsQuery.refetch();
    } catch (error) {
      setMessage({
        kind: "error",
        text: error instanceof Error ? errorText(error.message) : t("backupFailed"),
      });
    } finally {
      setCreating(false);
    }
  }

  async function restoreBackup(event: React.FormEvent) {
    event.preventDefault();
    if (!restoreFile) {
      setMessage({ kind: "error", text: t("restoreFileRequired") });
      return;
    }
    setRestoring(true);
    setMessage(null);
    try {
      const form = new FormData();
      form.set("file", restoreFile);
      form.set("passphrase", restorePassphrase);
      form.set("confirm", confirm.trim());
      form.set("secret", restoreSecret);
      const response = await apiFetch("/api/v3/backup/restore", {
        method: "POST",
        headers: { "x-workspace-id": workspaceId },
        body: form,
      });
      if (!response.ok) throw new Error(await readError(response));
      const result = (await response.json()) as { tables?: number; restoredAt?: string };
      setRestoreFile(null);
      setRestorePassphrase("");
      setRestoreSecret("");
      setConfirm("");
      setMessage({
        kind: "ok",
        text: t("restoreSuccess", {
          tables: result.tables ?? 0,
          time: result.restoredAt ? dateFormat.format(new Date(result.restoredAt)) : "",
        }),
      });
      router.refresh();
    } catch (error) {
      setMessage({
        kind: "error",
        text: error instanceof Error ? errorText(error.message) : t("restoreFailed"),
      });
    } finally {
      setRestoring(false);
    }
  }

  const last = backups?.[0];
  const loadError = backupsQuery.error
    ? errorText(backupsQuery.error instanceof Error ? backupsQuery.error.message : "failed")
    : null;
  const visibleMessage =
    message ?? (loadError ? { kind: "error" as const, text: loadError } : null);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">{t("backupTitle")}</h2>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t("backupHint")}</p>
            <ul className="mt-2 list-disc space-y-1 ps-5 text-xs text-muted-foreground">
              <li>{t("backupIncluded")}</li>
              <li>{t("backupLocation")}</li>
              <li>{t("backupNoCloud")}</li>
            </ul>
            <p className="mt-3 text-sm font-medium" role="status">
              {loading
                ? t("backupLoading")
                : last
                  ? t("lastBackup", { time: dateFormat.format(new Date(last.createdAt)) })
                  : t("neverBackedUp")}
            </p>
          </div>
        </div>

        <form
          onSubmit={(event) => void createBackup(event)}
          className="mt-4 grid gap-3 sm:max-w-xl"
        >
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">{t("backupPassphrase")}</span>
            <Input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={passphrase}
              onChange={(event) => setPassphrase(event.target.value)}
            />
          </label>
          {lockEnabled ? (
            <label className="grid gap-1 text-sm">
              <span className="text-muted-foreground">{t("lockPassphrase")}</span>
              <Input
                type="password"
                autoComplete="current-password"
                value={secret}
                onChange={(event) => setSecret(event.target.value)}
              />
            </label>
          ) : null}
          <p className="text-xs text-muted-foreground">{t("backupPassphraseHint")}</p>
          <div>
            <Button type="submit" disabled={creating || passphrase.length < 8}>
              <Archive className="size-4" aria-hidden />
              {creating ? t("backupCreating") : t("backupButton")}
            </Button>
          </div>
        </form>

        {backups && backups.length > 0 ? (
          <div className="mt-5">
            <h3 className="text-sm font-semibold">{t("backupListTitle")}</h3>
            <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
              {backups.slice(0, 8).map((backup) => (
                <li
                  key={backup.fileName}
                  className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs"
                >
                  <span className="min-w-0 flex-1 break-all font-mono" dir="ltr">
                    {backup.fileName}
                  </span>
                  <span className="text-muted-foreground">
                    {dateFormat.format(new Date(backup.createdAt))} · {formatSize(backup.sizeBytes)}
                  </span>
                  <a
                    href={`/api/v3/backup?file=${encodeURIComponent(backup.fileName)}`}
                    download
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border px-2 font-medium hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <Download className="size-3.5" aria-hidden />
                    {t("backupDownload")}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : !loading ? (
          <p className="mt-4 text-xs text-muted-foreground">{t("backupListEmpty")}</p>
        ) : null}
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-status-heads-up/15 text-[var(--status-heads-up)]">
            <RotateCcw className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">{t("restoreTitle")}</h2>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t("restoreHint")}</p>
          </div>
        </div>
        <form
          onSubmit={(event) => void restoreBackup(event)}
          className="mt-4 grid gap-3 sm:max-w-xl"
        >
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">{t("restoreFile")}</span>
            <input
              type="file"
              accept=".pennyv3,application/octet-stream"
              required
              onChange={(event) => setRestoreFile(event.target.files?.[0] ?? null)}
              className="min-h-11 rounded-xl border border-input bg-background px-3 py-2 text-sm"
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">{t("backupPassphrase")}</span>
            <Input
              type="password"
              autoComplete="off"
              required
              minLength={8}
              value={restorePassphrase}
              onChange={(event) => setRestorePassphrase(event.target.value)}
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">{t("restoreConfirmLabel")}</span>
            <Input
              required
              autoComplete="off"
              dir="ltr"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
            <span className="text-xs text-muted-foreground">{t("restoreConfirmHint")}</span>
          </label>
          {lockEnabled ? (
            <label className="grid gap-1 text-sm">
              <span className="text-muted-foreground">{t("lockPassphrase")}</span>
              <Input
                type="password"
                autoComplete="current-password"
                value={restoreSecret}
                onChange={(event) => setRestoreSecret(event.target.value)}
              />
            </label>
          ) : null}
          <div>
            <Button type="submit" variant="destructive" disabled={restoring || !restoreFile}>
              {restoring ? t("restoreRunning") : t("restoreButton")}
            </Button>
          </div>
        </form>
      </section>

      {visibleMessage ? (
        <p
          role={visibleMessage.kind === "error" ? "alert" : "status"}
          className={
            visibleMessage.kind === "error"
              ? "rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              : "rounded-xl border border-status-on-track/40 bg-status-on-track/10 px-3 py-2 text-sm"
          }
        >
          {visibleMessage.text}
        </p>
      ) : null}
    </div>
  );
}
