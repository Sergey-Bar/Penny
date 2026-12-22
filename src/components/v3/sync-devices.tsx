"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Copy, MonitorSmartphone, QrCode, ShieldOff } from "lucide-react";
import qrcode from "qrcode-generator";
import { toast } from "sonner";
import type { DeviceSummary } from "@penny/db";
import { fetchJSON, jsonInit } from "@/lib/api/core";
import { Button } from "@/components/ui/button";

function PairQr({ url, label }: { url: string; label: string }) {
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount();
  const cells: string[] = [];
  for (let r = 0; r < n; r += 1)
    for (let c = 0; c < n; c += 1) if (qr.isDark(r, c)) cells.push(`M${c + 4},${r + 4}h1v1h-1z`);
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${n + 8} ${n + 8}`}
      className="size-36 rounded bg-white p-1"
      shapeRendering="crispEdges"
    >
      <path d={cells.join("")} fill="black" />
    </svg>
  );
}

function dateLocale(locale: string): string {
  if (locale === "he") return "he-IL";
  if (locale === "ru") return "ru-RU";
  if (locale === "fr") return "fr-FR";
  return "en-GB";
}

const PLATFORMS = ["ios", "android", "desktop", "web"] as const;
type Platform = (typeof PLATFORMS)[number];

interface PairedDevice {
  deviceId: string;
  token: string;
  expiresAt: string;
}

export function SyncDevices({
  initial,
  workspaceId,
}: {
  initial: DeviceSummary[];
  workspaceId: string;
}) {
  const t = useTranslations("v3Devices");
  const locale = useLocale();
  const ws = { "x-workspace-id": workspaceId };
  const [devices, setDevices] = useState(initial);
  const [name, setName] = useState("");
  const [platform, setPlatform] = useState<Platform>("ios");
  const [paired, setPaired] = useState<PairedDevice | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);
  const date = new Intl.DateTimeFormat(dateLocale(locale), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jerusalem",
  });

  async function refresh() {
    const body = await fetchJSON<{ devices: DeviceSummary[] }>("/api/v3/devices", {
      headers: ws,
    });
    setDevices(body.devices);
  }

  async function create() {
    setBusy("create");
    try {
      const body = await fetchJSON<PairedDevice>("/api/v3/devices", {
        ...jsonInit("POST", { name: name.trim(), platform }),
        headers: { "content-type": "application/json", ...ws },
      });
      setPaired(body);
      setName("");
      void refresh().catch(() => toast(t("refreshFailed")));
    } catch {
      toast.error(t("failed"));
    } finally {
      setBusy(null);
    }
  }

  async function revoke(id: string) {
    setBusy(id);
    try {
      await fetchJSON(`/api/v3/devices/${id}`, { method: "DELETE", headers: ws });
      setConfirmRevoke(null);
      if (paired?.deviceId === id) setPaired(null);
      void refresh().catch(() => toast(t("refreshFailed")));
    } catch {
      toast.error(t("failed"));
    } finally {
      setBusy(null);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(paired!.token);
      toast.success(t("copied"));
    } catch {
      toast.error(t("failed"));
    }
  }

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">{t("title")}</h2>
        <p className="max-w-3xl text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">{t("name")}</span>
            <input
              className="w-48 rounded-xl border border-input bg-background px-3 py-2"
              value={name}
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">{t("platform")}</span>
            <select
              className="rounded-xl border border-input bg-background px-3 py-2"
              value={platform}
              onChange={(event) => setPlatform(event.target.value as Platform)}
            >
              {PLATFORMS.map((value) => (
                <option key={value} value={value}>
                  {t(`platforms.${value}`)}
                </option>
              ))}
            </select>
          </label>
          <Button size="sm" onClick={() => void create()} disabled={busy !== null}>
            {t("create")}
          </Button>
        </div>

        {paired ? (
          <div className="mt-4 rounded-xl border border-border bg-background/60 p-3">
            <p className="text-sm font-medium">{t("tokenTitle")}</p>
            <p className="mb-2 text-xs text-muted-foreground">{t("tokenHint")}</p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                readOnly
                value={paired.token}
                aria-label={t("tokenTitle")}
                className="min-w-0 flex-1 rounded-xl border border-input bg-background px-3 py-2 font-mono text-xs"
              />
              <Button size="sm" variant="outline" onClick={() => void copy()}>
                <Copy className="size-4" aria-hidden />
                {t("copy")}
              </Button>
            </div>
            {typeof window !== "undefined" ? (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <PairQr
                  url={`${window.location.origin}/v3/pair?token=${encodeURIComponent(paired.token)}`}
                  label={t("pairQr")}
                />
                <div className="min-w-0 space-y-1 text-xs text-muted-foreground">
                  <p className="flex items-center gap-1 font-medium text-foreground">
                    <QrCode className="size-4" aria-hidden />
                    {t("pairLink")}
                  </p>
                  <a
                    href={`/v3/pair?token=${encodeURIComponent(paired.token)}`}
                    className="block break-all font-mono text-primary hover:underline"
                    dir="ltr"
                  >
                    {`${window.location.origin}/v3/pair?token=${paired.token}`}
                  </a>
                  <p>{t("tokenHint")}</p>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {devices.length === 0 ? (
        <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
          {t("empty")}
        </p>
      ) : (
        <ul className="space-y-2">
          {devices.map((device) => (
            <li
              key={device.id}
              className="rounded-2xl border border-border bg-card p-4"
              data-device={device.id}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <MonitorSmartphone className="mt-0.5 size-5 text-muted-foreground" aria-hidden />
                  <div className="min-w-0">
                    <p className="font-semibold">{device.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {t(`platforms.${device.platform}`)} · {device.keyId}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("created")}: {date.format(new Date(device.createdAt))} · {t("lastSeen")}:{" "}
                      {device.lastSeenAt ? date.format(new Date(device.lastSeenAt)) : t("never")}
                    </p>
                    {device.tokens.map((token) => (
                      <p key={token.id} className="text-xs text-muted-foreground">
                        {t("expires")}: {date.format(new Date(token.expiresAt))} ·{" "}
                        {token.scopes.join(", ")}
                      </p>
                    ))}
                  </div>
                </div>
                {confirmRevoke === device.id ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void revoke(device.id)}
                      disabled={busy === device.id}
                      autoFocus
                    >
                      {t("confirm")}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setConfirmRevoke(null)}>
                      {t("cancel")}
                    </Button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmRevoke(device.id)}
                    disabled={busy !== null}
                  >
                    <ShieldOff className="size-4" aria-hidden />
                    {t("revoke")}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
