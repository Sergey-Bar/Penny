"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useState } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SettingCard } from "@/components/settings/section-shell";
import { ConsentPreview } from "@/components/pip/consent-preview";
import { fetchJSON } from "@/lib/api";

interface MemoryRow {
  id: number;
  kind: string;
  key: string;
  value: unknown;
  source: string;
  confidence: number;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface Consent {
  provider: string;
  scopes: string[];
  granted: boolean;
  updatedAt: string;
}

interface PipStatus {
  enabled: boolean;
  provider: string | null;
  scopes: string[];
  consent: Consent[];
}

const KINDS = ["goal", "preference", "constraint", "decision", "life-event"] as const;

function describeValue(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(describeValue).filter(Boolean).join(", ");
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, child]) => `${key}: ${describeValue(child)}`)
      .join(" · ");
  }
  return "";
}

async function loadStatus(): Promise<PipStatus> {
  const data = await fetchJSON<Partial<PipStatus>>("/api/pip/status");
  return {
    enabled: data.enabled === true,
    provider: data.provider ?? null,
    scopes: data.scopes ?? [],
    consent: data.consent ?? [],
  };
}

async function loadMemory(): Promise<MemoryRow[]> {
  const data = await fetchJSON<{ memory?: MemoryRow[] }>("/api/pip/memory");
  return data.memory ?? [];
}

export function PipMemorySection() {
  const t = useTranslations("settings.pip");
  const qc = useQueryClient();
  const status = useQuery({ queryKey: ["pip-status"], queryFn: loadStatus });
  const memory = useQuery({
    queryKey: ["pip-memory"],
    queryFn: loadMemory,
    enabled: status.data?.enabled === true,
  });
  const [kind, setKind] = useState<string>(KINDS[0]);
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);

  function resetForm() {
    setEditingId(null);
    setKind(KINDS[0]);
    setKey("");
    setValue("");
    setExpiresAt("");
  }

  function beginEdit(row: MemoryRow) {
    setEditingId(row.id);
    setKind(KINDS.includes(row.kind as (typeof KINDS)[number]) ? row.kind : KINDS[0]);
    setKey(row.key);
    setValue(typeof row.value === "string" ? row.value : JSON.stringify(row.value ?? ""));
    setExpiresAt(row.expiresAt?.slice(0, 10) ?? "");
  }

  async function save() {
    if (!key.trim()) return;
    let parsed: unknown = value;
    try {
      parsed = value.trim() ? JSON.parse(value) : null;
    } catch {
      // A plain string is a valid memory value; JSON is only a convenience.
    }
    const editing = editingId != null;
    try {
      await fetchJSON("/api/pip/memory", {
        method: editingId == null ? "POST" : "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...(editingId == null ? {} : { id: editingId }),
          kind,
          key: key.trim(),
          value: parsed,
          confidence: 1,
          expiresAt: expiresAt || null,
        }),
      });
    } catch {
      return toast.error(editing ? t("save") : t("add"));
    }
    resetForm();
    await qc.invalidateQueries({ queryKey: ["pip-memory"] });
    toast.success(editing ? t("updated") : t("saved"));
  }

  async function remove(id: number) {
    try {
      await fetchJSON("/api/pip/memory", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id }),
      });
    } catch {
      return toast.error(t("delete"));
    }
    await qc.invalidateQueries({ queryKey: ["pip-memory"] });
    toast.success(t("deleted"));
  }

  async function setConsent(provider: string, scopes: string[], granted: boolean) {
    try {
      await fetchJSON("/api/pip/consent", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider, scopes, granted }),
      });
    } catch {
      return toast.error(t("save"));
    }
    await qc.invalidateQueries({ queryKey: ["pip-status"] });
    toast.success(granted ? t("saved") : t("deleted"));
  }

  if (!status.data) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        {status.isError ? t("disabled") : t("empty")}
      </p>
    );
  }

  const activeProvider = status.data.provider;
  const activeConsent = status.data.consent.find((row) => row.provider === activeProvider);

  return (
    <div className="space-y-5">
      <SettingCard title={t("memoryTitle")}>
        <p className="mb-3 text-sm text-muted-foreground">{t("memoryHint")}</p>
        {memory.isError ? (
          <p role="alert" className="text-sm">
            {t("empty")}
          </p>
        ) : !memory.data || memory.data.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul className="mb-4 divide-y divide-border">
            {memory.data.map((row) => (
              <li key={row.id} className="flex items-start gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-pretty">
                    {t(`kinds.${row.kind}`)}: {row.key}
                  </div>
                  <div className="text-xs text-pretty text-muted-foreground">
                    {describeValue(row.value)}
                    {row.expiresAt ? ` · ${t("expires")} ${row.expiresAt.slice(0, 10)}` : ""}
                  </div>
                  <details className="mt-1 text-caption text-muted-foreground">
                    <summary className="cursor-pointer">{t("details")}</summary>
                    <p className="mt-1">
                      {t("confidenceValue", { value: Math.round(row.confidence * 100) })} ·{" "}
                      {t("sourceValue", { value: row.source })}
                    </p>
                  </details>
                </div>
                <div className="flex shrink-0 items-center">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => beginEdit(row)}
                    aria-label={t("edit")}
                  >
                    <Pencil className="size-4" aria-hidden />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => remove(row.id)}
                    aria-label={t("delete")}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs text-muted-foreground">
            {t("kind")}
            <select
              value={kind}
              onChange={(event) => setKind(event.target.value)}
              className="mt-1 min-h-11 w-full rounded-lg border border-border bg-card px-3 text-sm"
            >
              {KINDS.map((option) => (
                <option key={option} value={option}>
                  {t(`kinds.${option}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-muted-foreground">
            {t("key")}
            <Input
              className="mt-1"
              value={key}
              onChange={(event) => setKey(event.target.value)}
              placeholder={t("keyPlaceholder")}
            />
          </label>
          <label className="text-xs text-muted-foreground sm:col-span-2">
            {t("value")}
            <Input
              className="mt-1"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder={t("valuePlaceholder")}
            />
          </label>
          <label className="text-xs text-muted-foreground">
            {t("expires")}
            <Input
              className="mt-1"
              type="date"
              value={expiresAt}
              onChange={(event) => setExpiresAt(event.target.value)}
            />
          </label>
          <div className="flex items-end gap-2">
            <Button onClick={save} disabled={!key.trim()}>
              {editingId == null ? (
                <Plus className="size-4" aria-hidden />
              ) : (
                <Pencil className="size-4" aria-hidden />
              )}
              {editingId == null ? t("add") : t("saveEdit")}
            </Button>
            {editingId != null && (
              <Button variant="ghost" onClick={resetForm}>
                <X className="size-4" aria-hidden />
                {t("cancel")}
              </Button>
            )}
          </div>
        </div>
      </SettingCard>

      <SettingCard title={t("consentTitle")}>
        {!activeProvider ? (
          <p className="px-4 pb-4 text-sm text-muted-foreground">{t("noProvider")}</p>
        ) : activeProvider === "ollama" ? (
          <div className="space-y-3 px-4 pb-4">
            <p className="text-sm text-muted-foreground">{t("localNoConsent")}</p>
            <ConsentPreview />
          </div>
        ) : (
          <div className="space-y-3 px-4 pb-4">
            <p className="text-sm text-pretty text-muted-foreground">
              {t("activeProvider", { provider: activeProvider })}
            </p>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={activeConsent?.granted ?? false}
                onChange={(event) =>
                  void setConsent(
                    activeProvider,
                    activeConsent?.scopes ?? status.data.scopes,
                    event.target.checked,
                  )
                }
              />
              {t("allowCloud", { provider: activeProvider })}
            </label>
            <p className="text-caption text-muted-foreground">{t("scopesLabel")}</p>
            <ul className="flex flex-wrap gap-2 text-caption">
              {(activeConsent?.scopes ?? status.data.scopes).map((scope) => (
                <li key={scope} className="rounded-full bg-muted px-2 py-0.5">
                  {t(`scope_${scope}`)}
                </li>
              ))}
            </ul>
            <ConsentPreview />
          </div>
        )}
      </SettingCard>
    </div>
  );
}
