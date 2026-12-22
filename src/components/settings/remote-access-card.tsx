"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Globe2 } from "lucide-react";
import qrcode from "qrcode-generator";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SettingCard, StatusChip } from "@/components/settings/section-shell";
import { fetchJSON } from "@/lib/api";
import { normalizeRemoteUsers, type RemoteAccessStatus } from "@/lib/remote-access";

type Mode = RemoteAccessStatus["mode"];

export function RemoteAccessCard() {
  const t = useTranslations("remoteAccess");
  const tLock = useTranslations("settings.privacy");
  const [status, setStatus] = useState<RemoteAccessStatus | null>(null);
  const [secret, setSecret] = useState("");
  const [mode, setMode] = useState<Mode>("off");
  const [host, setHost] = useState("");
  const [teamDomain, setTeamDomain] = useState("");
  const [aud, setAud] = useState("");
  const [users, setUsers] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  function errorCopy(error: unknown): string {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code ?? "")
        : "";
    if (code === "lock_required") return t("lockRequired");
    if (code === "lan_enabled") return t("errorLanEnabled");
    if (code === "host_required") return t("errorHostRequired");
    if (code === "users_required") return t("usersRequired");
    if (code === "local_host") return t("errorLocalHost");
    if (code === "bad_mode") return t("errorBadMode");
    if (code === "remote_proxy_conflict") return t("errorProxyConflict");
    if (code === "wrong" || code === "wait") return t(`errorLock_${code}`);
    return t("errorFailed");
  }

  useEffect(() => {
    let cancelled = false;
    fetchJSON<RemoteAccessStatus>("/api/remote-access")
      .then((value) => {
        if (cancelled) return;
        setStatus(value);
        setMode(value.mode);
        setHost(value.host ?? "");
        setTeamDomain(value.teamDomain ?? "");
        setAud(value.aud ?? "");
        setUsers(value.users.join(", "));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const next = await fetchJSON<RemoteAccessStatus>("/api/remote-access", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          host,
          teamDomain,
          aud,
          secret,
          users: users
            .split(/[\s,;]+/)
            .map((entry) => entry.trim())
            .filter(Boolean),
        }),
      });
      setStatus(next);
      setUsers(next.users.join(", "));
      setSecret("");
      setMessage({ kind: "ok", text: t("saved") });
    } catch (error) {
      setMessage({ kind: "error", text: errorCopy(error) });
    } finally {
      setSaving(false);
    }
  }

  async function disable() {
    setSaving(true);
    setMessage(null);
    try {
      const next = await fetchJSON<RemoteAccessStatus>("/api/remote-access", { method: "DELETE" });
      setStatus(next);
      setMode("off");
      setUsers("");
      setMessage({ kind: "ok", text: t("saved") });
    } catch (error) {
      setMessage({ kind: "error", text: errorCopy(error) });
    } finally {
      setSaving(false);
    }
  }

  if (!status) return null;
  const envManaged = status.source === "env";
  const active = status.mode !== "off";
  const proxyNeedsUsers = mode === "proxy" && normalizeRemoteUsers(users).length === 0;
  // Turning the second network path on asks for the lock passphrase again.
  const needsSecret = status.lockEnabled && !active && mode !== "off";
  const lockRequired = !status.lockEnabled && mode !== "off";
  const hostMissing = mode !== "off" && host.trim().length === 0;

  return (
    <SettingCard
      title={t("title")}
      description={t("description")}
      aside={<StatusChip on={active} label={active ? t("mode") : t("modeOff")} />}
    >
      <div className="space-y-4">
        <p className="flex items-center gap-2 text-footnote text-muted-foreground">
          <Globe2 className="size-4" aria-hidden />
          {active ? t("active", { host: status.host ?? "" }) : t("inactive")}
        </p>
        {active && status.host ? (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-muted/30 p-3">
            <div
              role="img"
              className="[&_svg]:size-28"
              aria-label={t("qrLabel", { host: status.host })}
              // The generator returns a self-contained SVG string; no remote image is loaded.
              dangerouslySetInnerHTML={{ __html: remoteQr(status.host) }}
            />
            <p className="max-w-56 text-caption text-muted-foreground">{t("qrHint")}</p>
          </div>
        ) : null}
        {!status.lockEnabled && mode !== "off" && (
          <p
            className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-footnote text-destructive"
            role="alert"
          >
            {t("lockRequired")}
          </p>
        )}
        {envManaged && (
          <p className="rounded-xl border border-border bg-muted/40 p-3 text-footnote">
            {t("envManaged")}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="remote-mode">{t("mode")}</Label>
            <select
              id="remote-mode"
              value={mode}
              disabled={envManaged}
              onChange={(event) => setMode(event.target.value as Mode)}
              className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="off">{t("modeOff")}</option>
              <option value="proxy">{t("modeProxy")}</option>
              <option value="quick">{t("modeQuick")}</option>
              <option value="named">{t("modeNamed")}</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="remote-host">{t("host")}</Label>
            <Input
              id="remote-host"
              value={host}
              disabled={envManaged || mode === "off"}
              onChange={(event) => setHost(event.target.value)}
              placeholder={mode === "proxy" ? t("hostTailscaleHint") : t("hostHint")}
              dir="ltr"
              className={mode === "proxy" ? "font-mono" : undefined}
            />
          </div>
          {mode === "named" && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="remote-team">{t("teamDomain")}</Label>
                <Input
                  id="remote-team"
                  value={teamDomain}
                  disabled={envManaged}
                  onChange={(event) => setTeamDomain(event.target.value)}
                  placeholder={t("teamDomainHint")}
                  dir="ltr"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="remote-aud">{t("aud")}</Label>
                <Input
                  id="remote-aud"
                  value={aud}
                  disabled={envManaged}
                  onChange={(event) => setAud(event.target.value)}
                  dir="ltr"
                />
              </div>
            </>
          )}
          {mode === "proxy" && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="remote-users">{t("users")}</Label>
              <Input
                id="remote-users"
                value={users}
                disabled={envManaged}
                onChange={(event) => setUsers(event.target.value)}
                placeholder={t("usersHint")}
                dir="ltr"
                className="font-mono"
                aria-describedby="remote-users-help"
              />
              <p id="remote-users-help" className="text-footnote text-muted-foreground">
                {t("usersHelp")}
              </p>
            </div>
          )}
        </div>
        {mode === "quick" && (
          <p className="rounded-xl border border-status-heads-up/40 bg-status-heads-up/10 p-3 text-footnote">
            {t("quickWarning")}
          </p>
        )}
        {mode === "named" && (
          <p className="text-footnote text-muted-foreground">{t("namedHelp")}</p>
        )}
        {mode === "proxy" && (
          <div className="space-y-2">
            <p className="text-footnote text-muted-foreground">{t("proxyHelp")}</p>
            <p className="rounded-xl border border-status-heads-up/40 bg-status-heads-up/10 p-3 text-footnote">
              {t("proxyNoFunnel")}
            </p>
            {proxyNeedsUsers && (
              <p className="text-footnote text-destructive" role="alert">
                {t("usersRequired")}
              </p>
            )}
          </div>
        )}
        {needsSecret && (
          <div className="space-y-1.5">
            <Label htmlFor="remote-lock-secret">{tLock("lockCurrent")}</Label>
            <Input
              id="remote-lock-secret"
              type="password"
              autoComplete="current-password"
              value={secret}
              onChange={(event) => setSecret(event.target.value)}
              dir="ltr"
            />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={() => void save()}
            disabled={
              saving ||
              envManaged ||
              (needsSecret && !secret) ||
              lockRequired ||
              hostMissing ||
              proxyNeedsUsers
            }
          >
            {t("save")}
          </Button>
          <Button variant="ghost" onClick={() => void disable()} disabled={saving || envManaged}>
            {t("disable")}
          </Button>
          {message && (
            <span
              className={
                message.kind === "error"
                  ? "text-footnote text-destructive"
                  : "text-footnote text-muted-foreground"
              }
              role={message.kind === "error" ? "alert" : "status"}
            >
              {message.text}
            </span>
          )}
        </div>
      </div>
    </SettingCard>
  );
}

/** A local QR for the remote URL; the SVG is generated in the page, never fetched. */
function remoteQr(host: string): string {
  const url = /^https?:\/\//i.test(host) ? host : `https://${host}`;
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}
