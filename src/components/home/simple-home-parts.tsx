"use client";

import { Fragment, useId, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { AlertCircle, ChevronDown, MoreVertical, Plus, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDateTime } from "@/lib/formatters";
import { shekels } from "@/lib/money";
import { getTransactions } from "@/lib/api";
import type { Week } from "@/lib/simple-cashflow";

export type LineView = {
  key: string;
  title: string;
  tone: string;
  spent: number;
  expected: number;
  spentLabel: string;
  expectedLabel: string;
  showLeft?: boolean;
  noMeter?: boolean;
  menu?: React.ReactNode;
  sections: { label: string; total?: number; content: React.ReactNode }[];
};

/**
 * Spend as a heat map: every category is a tile, tinted by how much of the biggest spend it carries, so a
 * household with twenty categories sees the shape of the month at once and opens one with a tap.
 */
export function HeatMap({
  lines,
  split = 0,
  selected,
  onSelect,
  label,
}: {
  lines: LineView[];
  split?: number;
  selected: string;
  onSelect: (k: string) => void;
  label: string;
}) {
  const formatCurrency = useMoney();
  // Categories first, then the month's flows; the hairline keeps the two kinds apart without another heading.
  const groups =
    split > 0 && split < lines.length ? [lines.slice(0, split), lines.slice(split)] : [lines];
  return (
    <div
      role="group"
      aria-label={label}
      className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
    >
      {groups.map((group, gi) => {
        // Intensity is scaled per group: income is always the biggest number, and one shared scale washed every category tile out.
        const top = Math.max(...group.map((g) => g.spent), 1);
        return (
          <Fragment key={gi}>
            {gi > 0 && <div aria-hidden className="col-span-full my-0.5 h-px bg-border/70" />}
            {group.map((l) => {
              const sel = l.key === selected;
              const share = Math.max(0, Math.min(1, l.spent / top));
              const over = !!l.showLeft && l.expected > 0 && l.spent > l.expected;
              // One hue for every line: how deep it is says how much of the month went there. Red is kept for a line over its budget.
              const tint = over ? "var(--status-over)" : "var(--accent-color)";
              return (
                <button
                  key={l.key}
                  type="button"
                  aria-pressed={sel}
                  aria-label={l.title + ": " + formatCurrency(l.spent)}
                  onClick={() => onSelect(l.key)}
                  className={cn(
                    "flex flex-col gap-0.5 rounded-lg px-2 py-1.5 text-start transition-transform duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-ring",
                    sel ? "ring-2 ring-primary" : "",
                  )}
                  style={{
                    background:
                      "color-mix(in oklab, " +
                      tint +
                      " " +
                      (6 + Math.round(share * 34)) +
                      "%, var(--card))",
                  }}
                >
                  <span className="truncate text-caption leading-4 text-foreground/85">
                    {l.title}
                  </span>
                  <bdi className="truncate text-xs font-semibold tabular-nums">
                    {formatCurrency(l.spent)}
                  </bdi>
                </button>
              );
            })}
          </Fragment>
        );
      })}
    </div>
  );
}

/** Which categories get their own row: searchable checklist with select/clear all and a count. */
export function TrackPicker({
  options,
  onChange,
  compact,
}: {
  options: { id: number; name: string; on: boolean }[];
  onChange: (ids: number[], on: boolean) => void;
  compact?: boolean;
}) {
  const t = useTranslations("home.simple");
  const [q, setQ] = useState("");
  const count = options.filter((o) => o.on).length;
  const shown = options.filter((o) => o.name.toLowerCase().includes(q.trim().toLowerCase()));
  const bulk = (on: boolean) => {
    const ids = shown.filter((o) => o.on !== on).map((o) => o.id);
    if (ids.length) onChange(ids, on);
  };
  return (
    <Popover>
      <PopoverTrigger
        aria-label={t("trackCategory")}
        className={
          compact
            ? "tap-target relative grid size-9 place-items-center rounded-full text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
            : "flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-card/40 px-4 text-sm font-medium text-primary hover:bg-accent disabled:opacity-50 max-lg:min-h-14"
        }
        disabled={options.length === 0}
      >
        <Plus className="size-4" aria-hidden /> {!compact && t("trackCategory")}
        {count > 0 &&
          (compact ? (
            <span
              aria-hidden
              className="absolute -end-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-caption leading-4 text-primary-foreground tabular-nums"
            >
              {count}
            </span>
          ) : (
            <span className="rounded-full bg-primary/10 px-2 text-xs tabular-nums">{count}</span>
          ))}
      </PopoverTrigger>
      <PopoverContent className="flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 p-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("searchCategories") + "…"}
            aria-label={t("searchCategories")}
            className="min-h-11 w-full rounded-lg border border-border bg-background ps-8 pe-2 text-sm"
          />
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground" aria-live="polite">
            {t("selectedCount", { count, total: options.length })}
          </span>
          <span className="flex gap-1">
            <button
              type="button"
              className="min-h-9 rounded-md px-2 font-medium text-primary hover:bg-accent"
              onClick={() => bulk(true)}
            >
              {t("selectAll")}
            </button>
            <button
              type="button"
              className="min-h-9 rounded-md px-2 font-medium text-primary hover:bg-accent"
              onClick={() => bulk(false)}
            >
              {t("clearAll")}
            </button>
          </span>
        </div>
        <ul className="max-h-72 overflow-y-auto">
          {shown.map((o) => (
            <li key={o.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm hover:bg-accent">
                <input
                  type="checkbox"
                  checked={o.on}
                  onChange={(e) => onChange([o.id], e.target.checked)}
                  className="size-4 accent-[var(--primary)]"
                />
                <span className="min-w-0 flex-1 truncate">{o.name}</span>
              </label>
            </li>
          ))}
          {shown.length === 0 && (
            <li className="px-2 py-3 text-sm text-muted-foreground">{t("noMatches")}</li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/** Bank balance, with the accounts behind it, without leaving Simple mode. */
export function BalancePill({
  bank,
  accounts,
}: {
  bank: number | null;
  accounts: { provider: string; accountNumber: string; balance: number; updatedAt: string }[];
}) {
  const t = useTranslations("home.simple");
  const formatCurrency = useMoney();
  return (
    <Popover>
      <PopoverTrigger className="-ms-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-footnote text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        {t("bankBalance")}
        <span className="font-medium tabular-nums">{bank != null ? <Signed n={bank} /> : "—"}</span>
        <ChevronDown className="size-4" aria-hidden />
      </PopoverTrigger>
      <PopoverContent className="w-72">
        {accounts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noBalance")}</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {accounts.map((a) => (
              <li
                key={`${a.provider}-${a.accountNumber}`}
                className="flex items-center justify-between gap-3 py-2"
              >
                <bdi className="truncate">
                  {a.provider} · ••••{a.accountNumber.slice(-4)}
                </bdi>
                <span className="tabular-nums">
                  {a.balance < 0 ? (
                    <Signed n={a.balance} />
                  ) : (
                    <bdi>{formatCurrency(a.balance)}</bdi>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Ring colors: lavender, gold and sky, readable on the dark hero in every theme. */
export const RING = {
  income: "var(--ring-income)",
  spending: "var(--ring-spending)",
  savings: "var(--ring-savings)",
} as const;

/** Signed amount; shekels() keeps the minus with the number inside an isolate, so it never flips in RTL. */
export function Signed({ n }: { n: number }) {
  return <>{shekels(n, useLocale())}</>;
}

/** Every transaction in the range, page by page (the API caps a page at 200). */
export async function getAllTransactions(from: string, to: string) {
  const PAGE = 200;
  const all: Awaited<ReturnType<typeof getTransactions>>["transactions"] = [];
  for (let offset = 0; ; offset += PAGE) {
    const page = await getTransactions({ from, to, kind: "all", limit: PAGE, offset });
    all.push(...page.transactions);
    if (page.transactions.length < PAGE || all.length >= page.total) break;
  }
  return all;
}

/** Amounts as the rest of the app shows them: whole shekels, sign handled by the caller. */
export function useMoney() {
  const locale = useLocale();
  return (n: number) => shekels(Math.abs(n), locale);
}

/** Same surface as Advanced's CardShell, so Appearance settings (theme, glass, density) apply here too. */
export function Card({ children }: { children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border/60 bg-card">
      {children}
    </section>
  );
}

export function Head({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-2 px-5 pt-5 sm:px-6">
      <h2 className="card-title">{title}</h2>
      {children}
    </div>
  );
}

/** ⋮ on a tracked category: change what is expected this month, or stop tracking it. */
export function CardMenu({
  label,
  expected,
  onSave,
  onStop,
}: {
  label: string;
  expected: number;
  onSave: (v: number) => Promise<unknown>;
  onStop: () => void;
}) {
  const t = useTranslations("home.simple");
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  if (editing) {
    return (
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          const v = Number(value);
          if (value === "" || !Number.isFinite(v) || v < 0) return;
          onSave(Math.round(v)).then(
            () => setEditing(false),
            () => {},
          );
        }}
      >
        <input
          type="number"
          min={0}
          inputMode="numeric"
          aria-label={t("expectedFor", { name: label })}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="min-h-11 w-24 rounded-lg border border-border bg-background px-2 text-sm tabular-nums"
        />
        <button
          type="submit"
          className="min-h-11 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground"
        >
          {t("save")}
        </button>
        <button
          type="button"
          className="min-h-11 rounded-lg px-3 text-sm text-muted-foreground hover:bg-accent"
          onClick={() => setEditing(false)}
        >
          {t("cancel")}
        </button>
      </form>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="-me-2 -mt-2 grid size-11 place-items-center rounded-full hover:bg-accent"
        aria-label={t("cardMenu", { name: label })}
      >
        <MoreVertical className="h-5 w-5" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem
          onClick={() => {
            setValue(String(Math.round(expected)));
            setEditing(true);
          }}
        >
          {t("editExpected")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onStop}>{t("stopTracking")}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export type Run = { failed: boolean; at: string | null } | null;

/** When the data last synced; a failed sync links to the bank settings. */
export function SyncLine({ run }: { run: Run }) {
  const t = useTranslations("home.simple");
  const locale = useLocale();
  if (!run) return null;
  if (run.failed) {
    return (
      <Link
        href="/settings/connections"
        className="flex items-center gap-1 text-[var(--status-over)]"
      >
        <AlertCircle className="h-3.5 w-3.5" aria-hidden />
        {t("syncFailed")}
      </Link>
    );
  }
  if (!run.at) return null;
  const at = new Date(run.at);
  return (
    <span>
      {t("updated", {
        when: formatDateTime(at, locale, {
          day: "numeric",
          month: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
      })}
    </span>
  );
}

export function Meter({
  title,
  spent,
  expected,
  spentLabel,
  expectedLabel,
  tone,
  showLeft,
}: {
  title: string;
  spent: number;
  expected: number;
  spentLabel: string;
  expectedLabel: string;
  tone: string;
  showLeft?: boolean;
}) {
  const t = useTranslations("home.simple");
  const formatCurrency = useMoney();
  const pct = expected > 0 ? Math.min(100, (spent / expected) * 100) : spent > 0 ? 100 : 0;
  const over = spent - expected;
  const isOver = showLeft && over > 0;
  const bar = isOver ? "var(--status-over)" : tone;
  return (
    <div className="px-5 pb-5 pt-3 sm:px-6">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{spentLabel}</span>
        <span>{expectedLabel}</span>
      </div>
      <div className="flex justify-between text-lg tabular-nums">
        {/* The ring tones are pale (made for the dark hero); pulled toward the text color so they stay readable on light cards. */}
        <bdi
          className="font-semibold"
          style={{ color: `color-mix(in oklab, ${tone} 55%, var(--foreground))` }}
        >
          {formatCurrency(spent)}
        </bdi>
        <bdi className="text-muted-foreground">{formatCurrency(expected)}</bdi>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full"
        style={{ background: `color-mix(in oklab, ${bar} 18%, transparent)` }}
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={title}
        aria-valuetext={t("meterText", {
          spent: formatCurrency(spent),
          expected: formatCurrency(expected),
        })}
      >
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: bar }} />
      </div>
      {showLeft && (
        <p
          className={`mt-2 flex items-center gap-1 text-xs font-semibold ${isOver ? "text-status-over" : ""}`}
        >
          {isOver && <AlertCircle className="size-3.5" aria-hidden />}
          {isOver
            ? t("overBy", { amount: formatCurrency(over) })
            : t("leftAmount", { amount: formatCurrency(-over) })}
        </p>
      )}
    </div>
  );
}

/** A line's month by weeks: per week what was spent of its budget, a bar, and what is left or over. This week stands out. */
export function WeeksList({ weeks }: { weeks: Week[] }) {
  const t = useTranslations("home.simple");
  const formatCurrency = useMoney();
  const dates = new Intl.DateTimeFormat(useLocale(), { day: "numeric", month: "numeric" });
  return (
    <div className="pb-3">
      <p className="flex justify-end pb-1 text-xs text-muted-foreground">
        {t("spent")} / {t("weekBudget")}
      </p>
      <ol className="-mx-3 space-y-1">
        {weeks.map((w, i) => {
          const over = w.left < 0;
          const pct =
            w.share > 0 ? Math.min(100, (w.spent / w.share) * 100) : w.spent > 0 ? 100 : 0;
          const tone = over ? "var(--expense)" : "var(--status-on-track)";
          return (
            <li
              key={i}
              aria-current={w.current ? "date" : undefined}
              className={`rounded-xl px-3 py-2.5 ${w.current ? "bg-accent ring-1 ring-primary/30" : ""} ${w.future ? "text-muted-foreground" : ""}`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
                  {t("week", { n: i + 1 })}
                  {w.current && (
                    <span className="rounded-full bg-primary px-2 py-px text-caption font-semibold text-primary-foreground">
                      {t("thisWeek")}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-sm tabular-nums">
                  <bdi className="font-semibold">{formatCurrency(w.spent)}</bdi>
                  <span className="text-muted-foreground">
                    {" "}
                    / <bdi>{formatCurrency(w.share)}</bdi>
                  </span>
                </span>
              </div>
              <div
                className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-valuenow={Math.round(pct)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t("week", { n: i + 1 })}
                aria-valuetext={t("meterText", {
                  spent: formatCurrency(w.spent),
                  expected: formatCurrency(w.share),
                })}
              >
                <div
                  className="h-full rounded-full"
                  style={{ width: `${pct}%`, background: tone }}
                />
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-2 text-xs">
                <bdi className="tabular-nums text-muted-foreground">
                  {dates.formatRange(w.from, w.to)}
                </bdi>
                <span
                  className={`flex items-center gap-1 font-medium tabular-nums ${w.future ? "" : over ? "text-expense" : "text-status-on-track"}`}
                >
                  {over && <AlertCircle className="size-3.5" aria-hidden />}
                  {over
                    ? t("overBy", { amount: formatCurrency(w.left) })
                    : t("leftAmount", { amount: formatCurrency(w.left) })}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** A card's section: a label row that opens it, so a long page stays a list of headlines. */
export function Expand({
  label,
  total,
  defaultOpen,
  children,
}: {
  id: string;
  label: string;
  total?: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const formatCurrency = useMoney();
  const [open, setOpen] = useState(!!defaultOpen);
  const id = useId();
  return (
    <section className="border-t border-border">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-12 w-full items-center justify-between gap-3 px-5 text-sm font-medium transition-colors hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-ring sm:px-6"
      >
        <span className="flex items-center gap-1.5">
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
              open && "rotate-180",
            )}
            aria-hidden
          />
          {label}
        </span>
        {total != null && <bdi className="font-normal tabular-nums">{formatCurrency(total)}</bdi>}
      </button>
      {open && (
        <div id={id} className="px-5 sm:px-6">
          {children}
        </div>
      )}
    </section>
  );
}

export function Items({
  items,
}: {
  items: { id: number; date: string; description: string; amount: number }[];
}) {
  const formatCurrency = useMoney();
  const locale = useLocale();
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
  if (items.length === 0) return <p className="pb-3 text-sm text-muted-foreground">—</p>;
  return (
    <ul className="divide-y divide-border pb-1 text-sm">
      {items.map((x) => (
        <li key={x.id} className="flex items-center justify-between gap-3 py-2.5">
          <span className="min-w-0">
            <bdi className="block truncate">{x.description}</bdi>
            <span className="text-xs text-muted-foreground">
              {day.format(new Date(x.date.slice(0, 10) + "T00:00:00"))}
            </span>
          </span>
          <bdi className="tabular-nums">{formatCurrency(Math.abs(x.amount))}</bdi>
        </li>
      ))}
    </ul>
  );
}
