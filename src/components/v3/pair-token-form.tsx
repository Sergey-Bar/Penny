"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const TOKEN_KEY = "penny.v3.deviceToken";

export function PairTokenForm({ initialToken = "" }: { initialToken?: string }) {
  const t = useTranslations("v3Pair");
  const [token, setToken] = useState(initialToken);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function save(event: React.FormEvent) {
    event.preventDefault();
    const value = token.trim();
    if (!value) {
      setError(t("invalid"));
      return;
    }
    try {
      window.localStorage.setItem(TOKEN_KEY, value);
      setSaved(true);
      setError(null);
    } catch {
      setError(t("invalid"));
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <div>
        <h2 className="text-lg font-semibold">{t("pasteTitle")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("pasteHint")}</p>
      </div>
      <label className="grid gap-1 text-sm">
        <span className="text-muted-foreground">{t("tokenLabel")}</span>
        <Input
          value={token}
          onChange={(event) => {
            setToken(event.target.value);
            setSaved(false);
          }}
          dir="ltr"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={Boolean(error)}
        />
      </label>
      <p className="text-xs text-muted-foreground">{t("privacyNote")}</p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-status-on-track">
          {t("saved")} — {t("shownOnce")}
        </p>
      ) : null}
      <Button type="submit">{t("save")}</Button>
    </form>
  );
}
