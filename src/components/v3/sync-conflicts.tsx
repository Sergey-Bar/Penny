"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { SyncConflictDto, SyncConflictResolution } from "@penny/contracts";
import { ApiError, fetchJSON, jsonInit } from "@/lib/api/core";
import { Button } from "@/components/ui/button";

interface PendingDecision {
  id: string;
  resolution: SyncConflictResolution["resolution"];
}

function valueText(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

export function SyncConflicts({ initial }: { initial: SyncConflictDto[] }) {
  const t = useTranslations("v3Sync");
  const locale = useLocale();
  const [conflicts, setConflicts] = useState(initial);
  const [decision, setDecision] = useState<PendingDecision | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<"local" | "server" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const date = new Intl.DateTimeFormat(locale === "he" ? "he-IL" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  async function refresh() {
    const body = await fetchJSON<{ conflicts: SyncConflictDto[] }>("/api/v3/sync/conflicts");
    setConflicts(body.conflicts);
  }

  async function resolve(conflict: SyncConflictDto, resolution: PendingDecision["resolution"]) {
    setBusy(conflict.id);
    setError(null);
    setNotice(null);
    try {
      await fetchJSON(
        `/api/v3/sync/conflicts/${conflict.id}/resolve`,
        jsonInit("POST", { resolution }),
      );
      setNotice(resolution === "accept_local" ? "local" : "server");
      setDecision(null);
      await refresh();
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === "conflict_moved") {
        setError(t("moved"));
        await refresh();
      } else {
        setError(t("failed"));
      }
    } finally {
      setBusy(null);
    }
  }

  if (conflicts.length === 0) {
    return (
      <p
        role="status"
        className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground"
      >
        {t("empty")}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div aria-live="polite" className="text-sm">
        {notice ? (
          <p className="rounded-xl border border-border bg-card px-3 py-2">
            {t(notice === "local" ? "resolvedLocal" : "resolvedServer")}
          </p>
        ) : null}
        {error ? (
          <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">
            {error}
          </p>
        ) : null}
      </div>

      <ul className="space-y-3">
        {conflicts.map((conflict) => (
          <li
            key={conflict.id}
            className="rounded-2xl border border-border bg-card p-4 shadow-sm"
            data-conflict={conflict.id}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold">
                  {conflict.entityType}{" "}
                  <span className="text-muted-foreground">#{conflict.entityId}</span>
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t("versions", {
                    base: conflict.baseVersion,
                    server: conflict.serverVersion,
                  })}
                  {" · "}
                  {conflict.op === "delete" ? t("opDelete") : t("opUpsert")}
                </p>
              </div>
              <div className="text-end text-xs text-muted-foreground">
                <p>
                  {t("device")}:{" "}
                  <span className="font-mono">{conflict.deviceId?.slice(0, 8) ?? "—"}</span>
                </p>
                <p>
                  {t("created")}: {date.format(new Date(conflict.createdAt))}
                </p>
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-border/70 bg-background/40 p-3 text-sm">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t("localValue")}
              </p>
              {conflict.payload ? (
                <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                  {Object.entries(conflict.payload).map(([key, value]) => (
                    <div key={key} className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">{key}</dt>
                      <dd className="truncate text-end" title={valueText(value)}>
                        {valueText(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-muted-foreground">{t("opDelete")}</p>
              )}
            </div>

            <p className="mt-2 text-xs text-muted-foreground">{t("reason")}</p>

            {decision?.id === conflict.id ? (
              <div className="mt-3 rounded-xl border border-border bg-background/60 p-3">
                <p className="text-sm">
                  {t(decision.resolution === "accept_local" ? "confirmLocal" : "confirmServer")}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => resolve(conflict, decision.resolution)}
                    disabled={busy === conflict.id}
                  >
                    {busy === conflict.id ? t("resolving") : t("confirm")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDecision(null)}
                    disabled={busy === conflict.id}
                  >
                    {t("cancel")}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={() => setDecision({ id: conflict.id, resolution: "accept_local" })}
                  disabled={busy !== null}
                >
                  {t("keepLocal")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setDecision({ id: conflict.id, resolution: "keep_server" })}
                  disabled={busy !== null}
                >
                  {t("keepServer")}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
