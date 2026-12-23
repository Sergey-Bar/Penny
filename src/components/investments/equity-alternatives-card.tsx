"use client";

import { startTransition, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Plus, Trash2, BriefcaseBusiness, Gem } from "lucide-react";

import { Fold } from "@/components/ui/fold";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getAssets } from "@/lib/api";
import { ALTERNATIVE_TYPES, alternativeShare, staleAlternatives } from "@/lib/alternatives";
import { concentration, grantPosition, parseEquityGrant, type EquityGrant } from "@/lib/equity";
import { israelToday } from "@/lib/dates";
import { shekels } from "@/lib/money";

const GRANT_STORE = "penny.equityGrants.v2";
const ALT_STORE = "penny.alternatives.v2";

interface AlternativeHolding {
  id: string;
  name: string;
  kind: string;
  valueIls: number;
  asOf: string;
}

const EMPTY_GRANT = {
  kind: "rsu",
  company: "",
  symbol: "",
  grantDate: "",
  totalUnits: "",
  vestingMonths: "48",
  cliffMonths: "12",
  strike: "",
  price: "",
};

export function EquityAlternativesCard() {
  const t = useTranslations("equityAlternatives");
  const locale = useLocale();
  const assets = useQuery({ queryKey: ["assets"], queryFn: getAssets });
  const [grants, setGrants] = useState<EquityGrant[]>([]);
  const [alternatives, setAlternatives] = useState<AlternativeHolding[]>([]);
  const [grant, setGrant] = useState(EMPTY_GRANT);
  const [alt, setAlt] = useState({ kind: "real_estate", name: "", value: "", asOf: israelToday() });

  useEffect(() => {
    try {
      const savedGrants = window.localStorage.getItem(GRANT_STORE);
      if (savedGrants) startTransition(() => setGrants(JSON.parse(savedGrants) as EquityGrant[]));
      const savedAlts = window.localStorage.getItem(ALT_STORE);
      if (savedAlts)
        startTransition(() => setAlternatives(JSON.parse(savedAlts) as AlternativeHolding[]));
    } catch {
      // A corrupt local list must not block the page.
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(GRANT_STORE, JSON.stringify(grants));
      window.localStorage.setItem(ALT_STORE, JSON.stringify(alternatives));
    } catch {
      // Private browsing may refuse storage; the cards still work for this visit.
    }
  }, [grants, alternatives]);

  const portfolioTotal = assets.data?.totals.assets ?? 0;
  const today = israelToday();
  const grantRows = useMemo(
    () =>
      grants.map((item) => ({
        grant: item,
        position: grantPosition(item, today),
      })),
    [grants, today],
  );
  const equityValue = grantRows.reduce((sum, row) => sum + (row.position.totalValue ?? 0), 0);
  const equityConcentration = concentration(equityValue, portfolioTotal);
  const altShare = alternativeShare(
    alternatives.map((row) => ({ kind: row.kind, valueIls: row.valueIls })),
  );
  const stale = staleAlternatives(alternatives, today);
  const money = (value: number) => shekels(Math.round(value), locale);

  function addGrant() {
    const parsed = parseEquityGrant(grant);
    if (typeof parsed === "string") return;
    setGrants((current) => [...current, { ...parsed, id: `g-${Date.now()}` }]);
    setGrant(EMPTY_GRANT);
  }

  function addAlternative() {
    const value = Number(alt.value);
    if (!alt.name.trim() || !Number.isFinite(value) || value < 0) return;
    setAlternatives((current) => [
      ...current,
      {
        id: `a-${Date.now()}`,
        name: alt.name.trim(),
        kind: alt.kind,
        valueIls: value,
        asOf: alt.asOf,
      },
    ]);
    setAlt({ kind: alt.kind, name: "", value: "", asOf: israelToday() });
  }

  return (
    <>
      <Fold title={t("equityTitle")} Icon={BriefcaseBusiness}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="equity-kind">{t("kind")}</Label>
            <Select
              value={grant.kind}
              onValueChange={(value) => setGrant({ ...grant, kind: value ?? "rsu" })}
            >
              <SelectTrigger id="equity-kind">
                <SelectValue>{(v: "rsu" | "option" | "espp") => t(`kind_${v}`)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="rsu">{t("kind_rsu")}</SelectItem>
                <SelectItem value="option">{t("kind_option")}</SelectItem>
                <SelectItem value="espp">{t("kind_espp")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="equity-company">{t("company")}</Label>
            <Input
              id="equity-company"
              value={grant.company}
              onChange={(event) => setGrant({ ...grant, company: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="equity-date">{t("grantDate")}</Label>
            <Input
              id="equity-date"
              type="date"
              value={grant.grantDate}
              onChange={(event) => setGrant({ ...grant, grantDate: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="equity-units">{t("units")}</Label>
            <Input
              id="equity-units"
              inputMode="decimal"
              value={grant.totalUnits}
              onChange={(event) => setGrant({ ...grant, totalUnits: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="equity-months">{t("vestingMonths")}</Label>
            <Input
              id="equity-months"
              inputMode="numeric"
              value={grant.vestingMonths}
              onChange={(event) => setGrant({ ...grant, vestingMonths: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="equity-price">{t("price")}</Label>
            <Input
              id="equity-price"
              inputMode="decimal"
              value={grant.price}
              onChange={(event) => setGrant({ ...grant, price: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="equity-strike">{t("strike")}</Label>
            <Input
              id="equity-strike"
              inputMode="decimal"
              value={grant.strike}
              onChange={(event) => setGrant({ ...grant, strike: event.target.value })}
            />
          </div>
          <div className="flex items-end">
            <Button onClick={addGrant}>
              <Plus aria-hidden /> {t("addGrant")}
            </Button>
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:col-span-2">
            <div>
              <dt className="text-caption text-muted-foreground">{t("equityValue")}</dt>
              <dd className="tabular-nums">{money(equityValue)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("equityShare")}</dt>
              <dd className="tabular-nums">
                {equityConcentration.share}% · {t(`level_${equityConcentration.level}`)}
              </dd>
            </div>
          </dl>
          <ul className="divide-y divide-border/60 sm:col-span-2">
            {grantRows.map(({ grant: item, position }) => (
              <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  <span className="block truncate">{item.company}</span>
                  <span className="block text-caption text-muted-foreground">
                    {position.vestedPct}% · {money(position.totalValue ?? 0)}
                  </span>
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={t("remove", { name: item.company })}
                  onClick={() =>
                    setGrants((current) => current.filter((row) => row.id !== item.id))
                  }
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      </Fold>

      <Fold title={t("alternativesTitle")} Icon={Gem}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="alt-kind">{t("altKind")}</Label>
            <Select
              value={alt.kind}
              onValueChange={(value) => setAlt({ ...alt, kind: value ?? "real_estate" })}
            >
              <SelectTrigger id="alt-kind">
                <SelectValue>{(v: string) => t(`alt_${v}`)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {ALTERNATIVE_TYPES.map((type) => (
                  <SelectItem key={type.kind} value={type.kind}>
                    {t(`alt_${type.kind}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="alt-name">{t("altName")}</Label>
            <Input
              id="alt-name"
              value={alt.name}
              onChange={(event) => setAlt({ ...alt, name: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="alt-value">{t("altValue")}</Label>
            <Input
              id="alt-value"
              inputMode="decimal"
              value={alt.value}
              onChange={(event) => setAlt({ ...alt, value: event.target.value })}
            />
          </div>
          <div className="flex items-end">
            <Button onClick={addAlternative}>
              <Plus aria-hidden /> {t("addAlternative")}
            </Button>
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:col-span-2">
            <div>
              <dt className="text-caption text-muted-foreground">{t("altShare")}</dt>
              <dd className="tabular-nums">{altShare.alternativePct}%</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("illiquidShare")}</dt>
              <dd className="tabular-nums">{altShare.illiquidPct}%</dd>
            </div>
          </dl>
          <ul className="divide-y divide-border/60 sm:col-span-2">
            {alternatives.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  <span className="block truncate">{row.name}</span>
                  <span className="block text-caption text-muted-foreground">
                    {row.kind} · {row.asOf}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums">{money(row.valueIls)}</span>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={t("remove", { name: row.name })}
                    onClick={() =>
                      setAlternatives((current) => current.filter((item) => item.id !== row.id))
                    }
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
          {stale.length > 0 && (
            <p className="text-caption text-muted-foreground sm:col-span-2">
              {t("stale", { names: stale.map((row) => row.name).join(", ") })}
            </p>
          )}
        </div>
      </Fold>
    </>
  );
}
