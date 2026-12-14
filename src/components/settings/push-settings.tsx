"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { apiFetch, fetchJSON } from "@/lib/api";
import { Button } from "@/components/ui/button";

type Status = "loading" | "unsupported" | "off" | "on" | "denied";

function applicationServerKey(value: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const raw = atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

export function PushSettings() {
  const t = useTranslations("pushSettings");
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        if (!cancelled) setStatus("unsupported");
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js");
      const subscription = await registration.pushManager.getSubscription();
      if (!cancelled) {
        setStatus(subscription ? "on" : Notification.permission === "denied" ? "denied" : "off");
      }
    })().catch(() => {
      if (!cancelled) setStatus("unsupported");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function enable() {
    setBusy(true);
    setMessage("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus("denied");
        return;
      }
      const config = await fetchJSON<{ publicKey: string }>("/api/v3/push/config");
      const registration = await navigator.serviceWorker.register("/sw.js");
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey(config.publicKey),
        }));
      const response = await apiFetch("/api/v3/push/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(subscription),
      });
      if (!response.ok) throw new Error(await response.text());
      setStatus("on");
      setMessage(t("enabled"));
    } catch {
      setMessage(t("error"));
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setMessage("");
    try {
      const registration = await navigator.serviceWorker.register("/sw.js");
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await apiFetch("/api/v3/push/subscribe", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
      setStatus("off");
      setMessage(t("disabled"));
    } catch {
      setMessage(t("error"));
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    setMessage("");
    try {
      const response = await apiFetch("/api/v3/push/test", { method: "POST" });
      if (!response.ok) throw new Error(await response.text());
      setMessage(t("testSent"));
    } catch {
      setMessage(t("error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <div>
        <h2 className="font-semibold">{t("title")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("lead")}</p>
      </div>
      <p className="text-sm" role="status">
        {status === "loading"
          ? t("loading")
          : status === "unsupported"
            ? t("unsupported")
            : status === "denied"
              ? t("denied")
              : status === "on"
                ? t("on")
                : t("off")}
      </p>
      <div className="flex flex-wrap gap-2">
        {status === "on" ? (
          <>
            <Button type="button" variant="outline" onClick={disable} disabled={busy}>
              {t("disable")}
            </Button>
            <Button type="button" onClick={test} disabled={busy}>
              {t("test")}
            </Button>
          </>
        ) : (
          <Button
            type="button"
            onClick={enable}
            disabled={busy || status === "loading" || status === "unsupported"}
          >
            {t("enable")}
          </Button>
        )}
      </div>
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
      <p className="text-xs text-muted-foreground">{t("privacy")}</p>
    </div>
  );
}
