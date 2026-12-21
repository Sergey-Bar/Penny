"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { SyncConflictDto, SyncConflictResolution } from "@penny/contracts";
import { toast } from "sonner";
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

function dateLocale(locale: string): string {
  if (locale === "he") return "he-IL";
  if (locale === "ru") return "ru-RU";
  return "en-GB";
}

const ENTITY_KEYS = new Set([
  "transactions",
  "accounts",
  "budgets",
  "goals",
  "categories",
  "assets",
  "planned",
  "rules",
  "settings",
  "profiles",
  "obligations",
  "payees",
  "excluded_merchants",
  "manual_recurring",
]);

const FIELD_KEYS = new Set([
  "amount",
  "description",
  "date",
  "accountNumber",
  "account_number",
  "categoryId",
  "category_id",
  "memo",
  "kind",
  "excluded",
  "is_excluded",
  "name",
  "targetAmount",
  "target_amount",
  "targetDate",
  "target_date",
  "label",
  "currency",
  "status",
  "notes",
  "symbol",
  "quantity",
  "price",
  "value",
  "type",
]);

const FIELD_ALIASES: Record<string, string> = {
  account_number: "accountNumber",
  category_id: "categoryId",
  is_excluded: "excluded",
  target_amount: "targetAmount",
  target_date: "targetDate",
};

export function SyncConflicts({
  initial,
  workspaceId,
}: {
  initial: SyncConflictDto[];
  workspaceId: string;
}) {
  const t = useTranslations("v3Sync");
  const locale = useLocale();
  const ws = { "x-workspace-id": workspaceId };
  const [conflicts, setConflicts] = useState(initial);
  const [decision, setDecision] = useState<PendingDecision | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const date = new Intl.DateTimeFormat(dateLocale(locale), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jerusalem",
  });

  const entityLabel = (entityType: string) =>
    ENTITY_KEYS.has(entityType) ? t(`entities.${entityType}`) : entityType;
  const fieldLabel = (key: string) => {
    const alias = FIELD_ALIASES[key] ?? key;
    return FIELD_KEYS.has(key) ? t(`fields.${alias}`) : key;
  };

  async function refresh() {
    const body = await fetchJSON<{ conflicts: SyncConflictDto[] }>("/api/v3/sync/conflicts", {
      headers: ws,
    });
    setConflicts(body.conflicts);
  }

  async function resolve(conflict: SyncConflictDto, resolution: PendingDecision["resolution"]) {
    setBusy(conflict.id);
    try {
      const init = jsonInit("POST", { resolution });
      await fetchJSON(`/api/v3/sync/conflicts/${conflict.id}/resolve`, {
        ...init,
        headers: { ...init.headers, ...ws },
      });
      setDecision(null);
      await refresh();
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === "conflict_moved") {
        toast.error(t("moved"));
        await refresh();
      } else {
        toast.error(t("failed"));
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
                  {entityLabel(conflict.entityType)}{" "}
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
                      <dt className="text-muted-foreground">{fieldLabel(key)}</dt>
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
