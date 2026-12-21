"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "penny.pwa.install.dismissed";

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua)) return true;
  // iPadOS reports a desktop Safari user agent but has touch.
  return /macintosh/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 1;
}

function isIosNonSafari(): boolean {
  if (typeof navigator === "undefined") return false;
  // Chrome, Firefox, Edge and Opera on iOS cannot install to the home screen.
  return /CriOS|FxiOS|EdgiOS|OPiOS/i.test(navigator.userAgent);
}

function isDesktopShell(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Electron\//i.test(navigator.userAgent);
}

function isAndroid(): boolean {
  return typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
}

function wasDismissed(): boolean {
  try {
    return window.localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberDismissal(): void {
  try {
    window.localStorage.setItem(DISMISS_KEY, "1");
  } catch {
    // Private mode; the prompt can appear again next launch.
  }
}

/**
 * A small install prompt for the PWA. Chrome/Android gets the native `beforeinstallprompt`; iOS
 * Safari has no such event, so it gets the Share -> Add to Home Screen instruction instead.
 */
export function InstallPrompt() {
  const t = useTranslations("pwa");
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const ios = isIos();
  const android = isAndroid();
  const insecure = typeof window !== "undefined" && window.isSecureContext === false;

  useEffect(() => {
    if (isStandalone() || wasDismissed() || isDesktopShell()) return;
    const handler = (installEvent: Event) => {
      installEvent.preventDefault();
      setEvent(installEvent as InstallEvent);
      setVisible(true);
    };
    const installed = () => {
      rememberDismissal();
      setVisible(false);
      setEvent(null);
    };
    window.addEventListener("beforeinstallprompt", handler);
    window.addEventListener("appinstalled", installed);
    // iOS Safari has no event; show after the first paint so it never blocks content. Other iOS
    // browsers cannot install, so they get no misleading instruction. Desktop browsers without the
    // install event get the install-guide link instead of a dead Install button. Plain HTTP on the
    // home network (phone LAN) is not a secure context: install, offline shell and push cannot work
    // there, so explain the HTTPS requirement instead of showing an Install button.
    const insecureNow = window.isSecureContext === false;
    const desktop = !isIos() && !isAndroid();
    const needsTimer = (isIos() && !isIosNonSafari()) || insecureNow || desktop;
    const timer = needsTimer ? window.setTimeout(() => setVisible(true), 1200) : undefined;
    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", installed);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    rememberDismissal();
    setVisible(false);
  };

  const desktop = !ios && !android;
  const title = insecure
    ? t("httpsTitle")
    : ios && !event
      ? t("iosTitle")
      : desktop && !event
        ? t("desktopTitle")
        : t("title");
  const body = insecure
    ? t("httpsBody")
    : ios && !event
      ? t("iosBody")
      : desktop && !event
        ? t("desktopBody")
        : t("body");

  return (
    <aside
      role="region"
      aria-label={t("title")}
      className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-lg rounded-2xl border border-border bg-card p-4 shadow-lg md:inset-x-auto md:end-6 md:bottom-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          {ios && !event ? (
            <Share className="size-5" aria-hidden />
          ) : (
            <Download className="size-5" aria-hidden />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{body}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {insecure || (ios && !event) ? (
              <Button size="sm" onClick={dismiss}>
                {t("gotIt")}
              </Button>
            ) : event ? (
              <Button
                size="sm"
                onClick={() => {
                  void event
                    .prompt()
                    .then(() => event.userChoice)
                    .then((choice) => {
                      if (choice.outcome === "accepted") setVisible(false);
                    });
                }}
              >
                {t("action")}
              </Button>
            ) : (
              <a
                href="https://sergey-bar.github.io/Penny/install.html"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-9 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-ring"
              >
                {t("desktopAction")}
              </a>
            )}
            <Button size="sm" variant="ghost" onClick={dismiss}>
              {t("notNow")}
            </Button>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t("dismiss")}
          className="rounded-lg p-1 text-muted-foreground hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </aside>
  );
}
