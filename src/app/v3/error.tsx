"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function V3Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("errors");

  useEffect(() => {
    console.error("[v3] page error", error);
  }, [error]);

  return (
    <div
      role="alert"
      className="mx-auto max-w-xl space-y-3 rounded-2xl border border-destructive/40 bg-card p-6"
    >
      <h1 className="text-xl font-semibold">{t("title")}</h1>
      <p className="text-sm text-muted-foreground">{t("hint")}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={reset}>
          {t("retry")}
        </Button>
        <Button type="button" variant="outline" onClick={() => window.location.reload()}>
          {t("reload")}
        </Button>
      </div>
    </div>
  );
}
