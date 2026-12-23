"use client";

import { useState } from "react";
import { toast } from "sonner";
import { loadPreference, storePreference } from "@/lib/preference-sync";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUp, ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MoneyBoard } from "./money-board";
import {
  hiddenHomeTiles,
  homeTileOrder,
  homeTileWidth,
  type HomeBoardPrefs,
  type HomeTileId,
  type HomeTileWidth,
} from "@/lib/home-board";
import { useHousehold } from "@/hooks/use-household";
import { CardError, CardSkeleton } from "./card-shell";
import { HomeHero } from "./home-hero";
import { CreditUtilization } from "./credit-utilization-card";
import { FireProgress } from "./fire-progress-card";
import { GoalsTile } from "./goals-tile";
import { MoneyOnTableTile } from "./money-on-table-tile";
import { RecurringPayments } from "./recurring-payments-card";
import { WhoSpent } from "./who-spent-card";
import {
  AttentionTile,
  BudgetTile,
  CashFlow,
  CategoriesWatchlist,
  ExpensesStructure,
  LatestTransactions,
} from "./board-data-cards";
import type { HomePayload } from "@/lib/types";

type TileId = HomeTileId;

/** The home dashboard: one grid of tiles. "Customize" hides or shows tiles, saved per profile. */
export function DashboardBoard({
  data,
  isLoading,
  isError,
  owner = "",
  onOwnerChange,
  month: shownMonth = "",
  onMonthChange,
  startEditing = false,
}: {
  data: HomePayload | undefined;
  isLoading: boolean;
  isError: boolean;
  owner?: string;
  onOwnerChange?: (owner: string) => void;
  month?: string;
  onMonthChange?: (month: string) => void;
  /** Open with "Customize" already on (the Customize button of the Focus view). */
  startEditing?: boolean;
}) {
  const tMot = useTranslations("moneyOnTable");
  const t = useTranslations("board");
  const qc = useQueryClient();
  const month = new Intl.DateTimeFormat(useLocale(), {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jerusalem",
  }).format(new Date());
  const [editing, setEditing] = useState(startEditing);
  const { household } = useHousehold();
  const pref = useQuery({
    queryKey: ["preference", "home-board"],
    queryFn: () => loadPreference("home-board"),
  });
  const prefs = (pref.data ?? {}) as HomeBoardPrefs;
  const hidden = hiddenHomeTiles(prefs);
  const order = homeTileOrder(prefs);
  const savePrefs = (patch: Partial<HomeBoardPrefs>) => {
    const next = { ...prefs, ...patch };
    qc.setQueryData(["preference", "home-board"], next);
    void storePreference("home-board", next).catch(() => toast.error(t("saveFailed")));
  };
  const toggle = (id: TileId, show: boolean) => {
    savePrefs({ hidden: show ? hidden.filter((x) => x !== id) : [...hidden, id] });
  };
  const moveTile = (id: TileId, delta: -1 | 1) => {
    const index = order.indexOf(id);
    const nextIndex = index + delta;
    if (index < 0 || nextIndex < 0 || nextIndex >= order.length) return;
    const next = [...order];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    savePrefs({ order: next });
  };
  const setTileWidth = (id: TileId, width: HomeTileWidth) => {
    savePrefs({
      width: { ...((prefs.width as Record<string, unknown> | undefined) ?? {}), [id]: width },
    });
  };
  const widthClass = (width: HomeTileWidth) =>
    width === "full"
      ? "col-span-full"
      : width === "wide"
        ? "col-span-1 md:col-span-2"
        : "col-span-1";
  const homeTile = (render: (d: HomePayload) => React.ReactNode, label: string) =>
    isError ? (
      <CardError label={label} />
    ) : isLoading || !data ? (
      <CardSkeleton label={label} height={240} />
    ) : (
      render(data)
    );
  const tiles: Record<TileId, { label: string; node: React.ReactNode }> = {
    // Drawn by the hero at the top of the board; listed here so it can still be hidden from "Customize".
    balance: { label: t("balance"), node: null },
    map: { label: t("mapTile"), node: <MoneyBoard /> },
    savings: { label: tMot("title"), node: <MoneyOnTableTile /> },
    budget: {
      label: t("budgetTile"),
      node: homeTile((d) => <BudgetTile data={d} />, t("budgetTile")),
    },
    latest: {
      label: t("latest"),
      node: homeTile((d) => <LatestTransactions data={d} />, t("latest")),
    },
    cashFlow: { label: t("cashFlow"), node: homeTile((d) => <CashFlow data={d} />, t("cashFlow")) },
    structure: {
      label: t("structure"),
      node: homeTile((d) => <ExpensesStructure data={d} />, t("structure")),
    },
    fire: { label: t("fire"), node: <FireProgress /> },
    watchlist: {
      label: t("watchlist"),
      node: homeTile((d) => <CategoriesWatchlist data={d} />, t("watchlist")),
    },
    recurring: { label: t("recurring"), node: <RecurringPayments /> },
    attention: {
      label: t("attention"),
      node: homeTile((d) => <AttentionTile data={d} />, t("attention")),
    },
    goals: { label: t("goals"), node: <GoalsTile /> },
    credit: { label: t("credit"), node: <CreditUtilization /> },
    members: { label: t("whoSpent"), node: <WhoSpent /> },
  };
  return (
    <div className="space-y-4">
      {editing && (
        <fieldset id="board-customize" className="rounded-2xl border border-border bg-card p-4">
          <legend className="px-1 text-sm font-semibold">{t("customizeTitle")}</legend>
          <div className="mt-1 space-y-2">
            {order
              .filter((id) => id !== "members" || household.members.length >= 2)
              .map((id, index) => (
                <div key={id} className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex min-h-10 min-w-40 flex-1 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:outline-2 has-focus-visible:outline-ring">
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--primary)]"
                      checked={!hidden.includes(id)}
                      onChange={(e) => toggle(id, e.target.checked)}
                    />
                    {tiles[id].label}
                  </label>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={t("moveUp")}
                    disabled={index === 0}
                    onClick={() => moveTile(id, -1)}
                  >
                    <ArrowUp className="size-4" aria-hidden />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={t("moveDown")}
                    disabled={index === order.length - 1}
                    onClick={() => moveTile(id, 1)}
                  >
                    <ArrowDown className="size-4" aria-hidden />
                  </Button>
                  <select
                    aria-label={t("width")}
                    className="min-h-10 rounded-lg border border-input bg-card px-2 text-sm"
                    value={homeTileWidth(prefs, id)}
                    onChange={(event) => setTileWidth(id, event.target.value as HomeTileWidth)}
                  >
                    <option value="normal">{t("widthNormal")}</option>
                    <option value="wide">{t("widthWide")}</option>
                    <option value="full">{t("widthFull")}</option>
                  </select>
                </div>
              ))}
          </div>
        </fieldset>
      )}
      {/* Dense packing: a wide tile never leaves a hole beside it. */}
      <div className="grid grid-flow-row-dense grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
        <HomeHero
          showBalance={!hidden.includes("balance")}
          owner={owner}
          onOwnerChange={onOwnerChange}
          month={shownMonth}
          onMonthChange={onMonthChange}
          monthLabel={month}
          editing={editing}
          onEdit={() => setEditing(!editing)}
          review={data?.needsAttention?.flagged ?? 0}
        />
        {order
          .filter(
            (id) =>
              id !== "balance" &&
              !hidden.includes(id) &&
              (id !== "members" || household.members.length >= 2),
          )
          .map((id) => (
            <div key={id} data-tile={id} className={widthClass(homeTileWidth(prefs, id))}>
              {tiles[id].node}
            </div>
          ))}
      </div>
    </div>
  );
}
