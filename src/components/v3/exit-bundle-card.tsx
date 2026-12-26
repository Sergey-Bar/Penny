"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Download, FileArchive } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/core";

interface ExitPreview {
  totalRows: number;
  tables: Array<{ table: string; rows: number }>;
  documents: number;
  excluded: string[];
}

interface ExportJobView {
  id: number;
  status: "queued" | "running" | "done" | "failed";
  fileName: string | null;
  sizeBytes: number | null;
  sha256: string | null;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}

function dateLocale(locale: string): string {
  if (locale === "he") return "he-IL";
  if (locale === "ru") return "ru-RU";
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
    return String(body.code ?? body.error ?? `http_${response.status}`);
  } catch {
    return `http_${response.status}`;
  }
}

/**
 * Exit bundle panel: preview the row/document counts, queue an asynchronous bundle job, follow its
 * status and download the finished file with its checksum. Polls only while a job is active.
 */
export function V3ExitBundleCard({
  workspaceId,
  preview,
}: {
  workspaceId: string;
  preview: ExitPreview;
}) {
  const t = useTranslations("v3Data");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const dateFormat = new Intl.DateTimeFormat(dateLocale(locale), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jerusalem",
  });

  const jobsQuery = useQuery({
    queryKey: ["v3-export-jobs", workspaceId],
    queryFn: async (): Promise<ExportJobView[]> => {
      const response = await apiFetch("/api/v3/data/export/jobs", {
        headers: { "x-workspace-id": workspaceId },
        cache: "no-store",
      });
      if (!response.ok) throw new Error(await readError(response));
      const data = (await response.json()) as { jobs?: ExportJobView[] };
      return data.jobs ?? [];
    },
    refetchInterval: (query) =>
      query.state.data?.some((job) => job.status === "queued" || job.status === "running")
        ? 2500
        : false,
  });

  const create = useMutation({
    mutationFn: async (): Promise<void> => {
      const response = await apiFetch("/api/v3/data/export/jobs", {
        method: "POST",
        headers: { "content-type": "application/json", "x-workspace-id": workspaceId },
      });
      if (!response.ok) throw new Error(await readError(response));
    },
    onSuccess: async () => {
      setMessage({ kind: "ok", text: t("exitQueued") });
      await queryClient.invalidateQueries({ queryKey: ["v3-export-jobs", workspaceId] });
    },
    onError: (error) => {
      const code = error instanceof Error ? error.message : "";
      const text =
        code === "conflict"
          ? t("exitConflict")
          : code === "jobs_unavailable"
            ? t("exitUnavailable")
            : t("exitError");
      setMessage({ kind: "error", text });
    },
  });

  const jobs = jobsQuery.data ?? [];
  const active = jobs.some((job) => job.status === "queued" || job.status === "running");
  const statusLabel: Record<ExportJobView["status"], string> = {
    queued: t("exitStatusQueued"),
    running: t("exitStatusRunning"),
    done: t("exitStatusDone"),
    failed: t("exitStatusFailed"),
  };

  return (
    <section
      className="rounded-2xl border border-border bg-card p-4"
      aria-labelledby="exit-bundle-title"
    >
      <div className="flex items-start gap-3">
        <FileArchive className="mt-0.5 size-5 text-muted-foreground" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 id="exit-bundle-title" className="text-lg font-semibold">
            {t("exitTitle")}
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t("exitHint")}</p>
          <p className="mt-2 text-sm">
            {t("exitPreview", {
              rows: preview.totalRows,
              tables: preview.tables.length,
              documents: preview.documents,
            })}
          </p>
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-muted-foreground">
              {t("exitPreviewDetails")}
            </summary>
            <ul className="mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-3">
              {preview.tables.slice(0, 18).map((row) => (
                <li key={row.table}>
                  <span dir="ltr">{row.table}</span>: {row.rows}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              {t("exitExcluded", { count: preview.excluded.length })}
            </p>
          </details>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setMessage(null);
                create.mutate();
              }}
              disabled={create.isPending || active}
            >
              {create.isPending ? t("exitCreating") : t("exitCreate")}
            </Button>
            {message ? (
              <span
                role={message.kind === "error" ? "alert" : "status"}
                className={
                  message.kind === "error"
                    ? "text-sm text-destructive"
                    : "text-sm text-muted-foreground"
                }
              >
                {message.text}
              </span>
            ) : null}
          </div>

          <div className="mt-4">
            {jobsQuery.isPending ? (
              <p className="text-sm text-muted-foreground">{t("exitLoading")}</p>
            ) : jobs.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("exitEmpty")}</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {jobs.map((job) => (
                  <li
                    key={job.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{statusLabel[job.status]}</span>
                      <span className="text-xs text-muted-foreground">
                        {dateFormat.format(new Date(job.createdAt))}
                      </span>
                      {job.sizeBytes != null ? (
                        <span className="text-xs text-muted-foreground tabular-nums" dir="ltr">
                          {formatSize(job.sizeBytes)}
                        </span>
                      ) : null}
                      {job.sha256 ? (
                        <span
                          className="text-xs text-muted-foreground tabular-nums"
                          dir="ltr"
                          title={job.sha256}
                        >
                          sha256 {job.sha256.slice(0, 12)}…
                        </span>
                      ) : null}
                    </span>
                    {job.status === "done" ? (
                      <a
                        href={`/api/v3/data/export/jobs/${job.id}/download`}
                        download
                        className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-border bg-background px-2.5 py-1.5 text-sm font-medium hover:bg-hover"
                      >
                        <Download className="size-4" aria-hidden />
                        {t("exitDownload")}
                      </a>
                    ) : null}
                    {job.status === "failed" ? (
                      <span className="text-xs text-destructive">{t("exitFailedHint")}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
