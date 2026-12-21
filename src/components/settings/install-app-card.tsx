"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SettingCard } from "@/components/settings/section-shell";

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DESKTOP_APP_URL = "https://sergey-bar.github.io/Penny/install.html";

function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches;
}

const noSubscription = () => () => undefined;

/** Shows the native install button when offered, and an honest instruction on iOS or desktop without it. */
export function InstallAppCard() {
  const t = useTranslations("settings.general");
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const ios = useSyncExternalStore(noSubscription, isIos, () => false);
  const standalone = useSyncExternalStore(noSubscription, isStandalone, () => false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    const done = () => setInstalled(true);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", done);
    };
  }, []);

  if (installed || standalone) return null;
  return (
    <SettingCard title={t("install")}>
      <p className="mb-3 text-sm text-muted-foreground">
        {event ? t("installHint") : ios ? t("installIos") : t("installDesktop")}
      </p>
      {event ? (
        <Button
          variant="outline"
          onClick={() => {
            void event.prompt();
            setEvent(null);
          }}
        >
          <Download className="size-4" aria-hidden />
          {t("installAction")}
        </Button>
      ) : ios ? null : (
        <a
          href={DESKTOP_APP_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-medium hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Download className="size-4" aria-hidden />
          {t("installAction")}
        </a>
      )}
    </SettingCard>
  );
}
