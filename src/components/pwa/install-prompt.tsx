"use client";

import { useEffect, useState } from "react";
import { Download, Share } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

import { requestInstall, useInstallOffer } from "./native-install";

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

let dismissedWithoutStorage = false;

function wasDismissed(): boolean {
  if (dismissedWithoutStorage) return true;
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
    // Remember this visit even if browser storage is blocked or full.
    dismissedWithoutStorage = true;
  }
}

// Record the first impression even if the visitor navigates away without dismissing it.
export function InstallPrompt() {
  const native = useInstallOffer();
  // A consumed offer must not leave a visible banner behind for the next one.
  return <InstallBanner key={String(native)} native={native} />;
}

function InstallBanner({ native }: { native: ReturnType<typeof useInstallOffer> }) {
  const t = useTranslations("pwa");
  const [visible, setVisible] = useState(false);
  const ios = isIos();
  const insecure = typeof window !== "undefined" && window.isSecureContext === false;

  useEffect(() => {
    if (native === "installed" || isStandalone()) {
      rememberDismissal();
      return;
    }
    if (isDesktopShell() || wasDismissed()) return;
    if (!native && !(isIos() && !isIosNonSafari()) && !insecure) return;
    const timer = window.setTimeout(
      () => {
        if (wasDismissed() || isStandalone()) return;
        rememberDismissal();
        setVisible(true);
      },
      native ? 0 : 1200,
    );
    return () => window.clearTimeout(timer);
  }, [native, insecure]);

  if (native === "installed" || !visible) return null;

  const dismiss = () => {
    rememberDismissal();
    setVisible(false);
  };

  const title = insecure ? t("httpsTitle") : native ? t("title") : t("iosTitle");
  const body = insecure ? t("httpsBody") : native ? t("body") : t("iosBody");

  return (
    <aside
      role="region"
      aria-label={t("title")}
      className="fixed inset-x-3 bottom-[calc(10rem+env(safe-area-inset-bottom))] z-20 mx-auto max-w-lg rounded-2xl border border-border bg-card p-4 shadow-lg md:inset-x-auto md:end-6 md:bottom-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          {ios && !insecure ? (
            <Share className="size-5" aria-hidden />
          ) : (
            <Download className="size-5" aria-hidden />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{body}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {native && !insecure ? (
              <>
                <Button
                  size="sm"
                  onClick={() => {
                    dismiss();
                    void requestInstall().catch(() => undefined);
                  }}
                >
                  {t("action")}
                </Button>
                <Button size="sm" variant="ghost" onClick={dismiss}>
                  {t("notNow")}
                </Button>
              </>
            ) : (
              <Button size="sm" onClick={dismiss}>
                {t("gotIt")}
              </Button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
