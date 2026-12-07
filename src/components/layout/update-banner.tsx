"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Download, X } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { fetchJSON } from "@/lib/api";
import { parseUpdateOffer } from "@/lib/update";

const LEGACY_KEY = "penny.updateDismissed";
const KEY_PREFIX = "penny.updateDismissed.";

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** One quiet row when a newer release exists; "Not now" hides it until the next version. */
export function UpdateBanner() {
  const t = useTranslations("update");
  const { data } = useQuery({
    queryKey: ["update"],
    queryFn: async () => (await fetchJSON<{ update: unknown }>("/api/update")).update,
    staleTime: 6 * 60 * 60 * 1000,
    retry: false,
  });
  const [dismissed, setDismissed] = useState<string | null>(() => read(LEGACY_KEY));

  // An unvalidated payload (an older server, a bad release tag) must never render a banner or a
  // dynamic translation key such as "how_undefined".
  const offer = parseUpdateOffer(data);
  if (!offer) return null;
  const { latest, url } = offer;
  if (dismissed === latest || read(`${KEY_PREFIX}${latest}`) === "1") return null;

  const installKey =
    offer.install === "desktop"
      ? "how_desktop"
      : offer.install === "docker"
        ? "how_docker"
        : "how_source";
  const desktop = offer.install === "desktop";

  const hide = () => {
    setDismissed(latest);
    try {
      localStorage.setItem(LEGACY_KEY, latest);
      localStorage.setItem(`${KEY_PREFIX}${latest}`, "1");
    } catch {
      // Storage is blocked or full: only a remembered preference is lost.
    }
  };

  return (
    <div
      role="status"
      data-testid="update-banner"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b bg-primary/10 px-4 py-2 text-footnote md:px-6"
    >
      <Download className="size-4 shrink-0 text-primary" aria-hidden />
      <span className="font-semibold">{t("title", { version: latest })}</span>
      <span className="min-w-0 flex-1 text-muted-foreground">{t(installKey)}</span>
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
      >
        {t(desktop ? "download" : "whatsNew")}
      </a>
      <IconButton label={t("dismiss")} size="icon-sm" variant="ghost" onClick={hide}>
        <X className="size-4" aria-hidden />
      </IconButton>
    </div>
  );
}
