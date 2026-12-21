"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { useState } from "react";
import { MonitorSmartphone, ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SettingCard } from "@/components/settings/section-shell";
import { fetchJSON, getAccess } from "@/lib/api";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

interface Session {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  userAgent: string | null;
  ip: string | null;
  current: boolean;
}

async function loadSessions(): Promise<Session[]> {
  // Access can be off (the default): sessions then do not exist, and asking for them is a 401.
  const access = await getAccess();
  if (!access.enabled || !access.user) return [];
  const data = await fetchJSON<{ sessions?: Session[] }>("/api/access/sessions");
  return data.sessions ?? [];
}

export function DevicesList() {
  const t = useTranslations("settings.devices");
  const locale = useLocale();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["access-sessions"], queryFn: loadSessions });
  const [confirmOthers, setConfirmOthers] = useState(false);
  const date = (value: string) =>
    new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value.replace(" ", "T") + "Z"));

  async function revoke(id: string) {
    try {
      await fetchJSON("/api/access/sessions", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id }),
      });
    } catch {
      return toast.error(t("revoke"));
    }
    await qc.invalidateQueries({ queryKey: ["access-sessions"] });
    toast.success(t("revoked"));
  }

  async function revokeOthers() {
    try {
      await fetchJSON("/api/access/sessions", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ others: true }),
      });
    } catch {
      return toast.error(t("revokeOthers"));
    }
    await qc.invalidateQueries({ queryKey: ["access-sessions"] });
    toast.success(t("revoked"));
  }

  return (
    <SettingCard
      title={t("title")}
      aside={
        <Button variant="outline" size="sm" onClick={() => setConfirmOthers(true)}>
          <ShieldOff className="size-4" aria-hidden />
          {t("revokeOthers")}
        </Button>
      }
    >
      <p className="mb-4 text-sm text-muted-foreground">{t("description")}</p>
      {q.isError ? (
        <p role="alert" className="text-sm">
          {t("empty")}
        </p>
      ) : !q.data ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t("empty")}
        </p>
      ) : q.data.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="divide-y divide-border">
          {q.data.map((session) => (
            <li key={session.id} className="flex flex-wrap items-center gap-3 py-3">
              <MonitorSmartphone className="size-5 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">
                  {session.userAgent ?? session.ip ?? "Browser"}
                  {session.current && (
                    <span className="ms-2 rounded-full bg-accent px-2 py-0.5 text-xs">
                      {t("current")}
                    </span>
                  )}
                </div>
                <div className="text-xs text-muted-foreground">
                  {t("created")} {date(session.createdAt)} · {t("lastSeen")}{" "}
                  {date(session.lastSeenAt)}
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={() => revoke(session.id)}>
                {t("revoke")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={confirmOthers}
        onOpenChange={setConfirmOthers}
        description={t("confirmOthers")}
        destructive
        onConfirm={() => void revokeOthers()}
      />
    </SettingCard>
  );
}
