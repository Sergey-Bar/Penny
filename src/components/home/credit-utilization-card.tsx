"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { getAssets } from "@/lib/api";
import { loadPreference, storePreference } from "@/lib/preference-sync";
import { creditUtilization, parseLimits } from "@/lib/credit-utilization";
import { accountLabel } from "@/lib/i18n-data";
import { CardError, CardSkeleton } from "./card-shell";
import { Tile, useMoney } from "./board-tile";

/** Credit utilization: card balances against limits the person enters once (banks don't send them). */
export function CreditUtilization() {
  const t = useTranslations("board");
  const tBanks = useTranslations("banks");
  const money = useMoney();
  const qc = useQueryClient();
  const assets = useQuery({ queryKey: ["assets"], queryFn: getAssets });
  const pref = useQuery({
    queryKey: ["preference", "card-limits"],
    queryFn: () => loadPreference("card-limits"),
  });
  const [editing, setEditing] = useState<string | null>(null);
  const tCommon = useTranslations("common");
  if (assets.isError) return <CardError label={t("credit")} />;
  if (!assets.data || !pref.isFetched) return <CardSkeleton label={t("credit")} height={200} />;
  const cards = assets.data.assets
    .filter((a) => a.isLiability && a.type === "credit")
    .map((a) => ({ name: a.name, label: accountLabel(a, tBanks), owed: a.valueIls ?? 0 }));
  const limits = parseLimits(pref.data);
  const u = creditUtilization(cards, limits);
  const save = (name: string, value: number) => {
    const next = { ...limits, [name]: value };
    if (!(value > 0)) delete next[name];
    qc.setQueryData(["preference", "card-limits"], next);
    void storePreference("card-limits", next).catch(() => toast.error(t("saveFailed")));
    setEditing(null);
  };
  const tone = (used: number) =>
    used > 0.7 ? "bg-expense" : used > 0.3 ? "bg-[var(--status-heads-up)]" : "bg-status-on-track";
  return (
    <Tile title={t("credit")} href="/accounts">
      {cards.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{t("noCards")}</p>
      ) : (
        <>
          {u.used != null && (
            <>
              <p className="flex items-baseline gap-2">
                <bdi className="text-2xl font-semibold tabular-nums">
                  {Math.round(u.used * 100)}%
                </bdi>
                <span className="text-xs text-muted-foreground">{t("utilized")}</span>
                <bdi className="ms-auto text-xs text-muted-foreground tabular-nums" data-money>
                  {money(u.owed)} / {money(u.limit)}
                </bdi>
              </p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div
                  className={`h-full rounded-full ${tone(u.used)}`}
                  style={{ width: `${Math.min(100, u.used * 100)}%` }}
                />
              </div>
            </>
          )}
          <ul className="mt-3 space-y-2.5">
            {u.rows.map((r) => (
              <li key={r.name} className="text-sm">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-medium" title={r.label}>
                    {r.label}
                  </span>
                  {editing === r.name ? (
                    <form
                      className="flex items-center gap-1"
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setEditing(null);
                      }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        save(r.name, Number(new FormData(e.currentTarget).get("limit")));
                      }}
                    >
                      <input
                        name="limit"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="100"
                        defaultValue={r.limit ?? ""}
                        aria-label={t("limitFor", { name: r.label })}
                        className="h-11 w-24 rounded-md border border-border bg-background px-2 text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-ring"
                      />
                      <button
                        type="submit"
                        className="h-11 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        {t("saveLimit")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(null)}
                        className="h-11 rounded-md px-2 text-xs text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        {tCommon("cancel")}
                      </button>
                    </form>
                  ) : r.limit ? (
                    <button
                      type="button"
                      onClick={() => setEditing(r.name)}
                      aria-label={t("editLimit", { name: r.label })}
                      className="rounded-md px-1 text-xs tabular-nums text-muted-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <bdi>
                        {money(r.owed)} / {money(r.limit)}
                      </bdi>{" "}
                      · <bdi>{Math.round((r.used ?? 0) * 100)}%</bdi>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditing(r.name)}
                      className="rounded-md px-1.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      {t("setLimit")}
                    </button>
                  )}
                </div>
                {r.used != null && (
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                    <div
                      className={`h-full rounded-full ${tone(r.used)}`}
                      style={{ width: `${Math.min(100, r.used * 100)}%` }}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
          {u.missing > 0 && <p className="mt-3 text-xs text-muted-foreground">{t("limitsHint")}</p>}
        </>
      )}
    </Tile>
  );
}
