"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Plus, Split } from "lucide-react";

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
import {
  holdingFromEvents,
  parseHoldingEvent,
  totalReturn,
  type HoldingEvent,
  type HoldingEventKind,
} from "@/lib/corporate-actions";
import { israelToday } from "@/lib/dates";
import { shekels } from "@/lib/money";

const EMPTY = {
  kind: "buy" as HoldingEventKind,
  date: israelToday(),
  quantity: "10",
  price: "100",
  fee: "0",
  taxWithheld: "",
};

export function CorporateActionsCard() {
  const t = useTranslations("corporateActions");
  const locale = useLocale();
  const [events, setEvents] = useState<HoldingEvent[]>([]);
  const [draft, setDraft] = useState(EMPTY);
  const [market, setMarket] = useState("1000");
  const position = holdingFromEvents(events);
  const returns = totalReturn(position, Number(market) || 0);
  const money = (value: number) => shekels(Math.round(value), locale);

  function add() {
    const parsed = parseHoldingEvent(draft);
    if (typeof parsed === "string") return;
    setEvents((current) => [...current, { ...parsed, id: Date.now() }]);
    setDraft({ ...EMPTY, kind: draft.kind });
  }

  return (
    <Fold title={t("title")} Icon={Split}>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="ca-kind">{t("kind")}</Label>
          <Select
            value={draft.kind}
            onValueChange={(value) =>
              setDraft({ ...draft, kind: (value ?? "buy") as HoldingEventKind })
            }
          >
            <SelectTrigger id="ca-kind">
              <SelectValue>{(v: string) => t(`kind_${v}`)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {["buy", "sell", "dividend", "withholding", "split"].map((kind) => (
                <SelectItem key={kind} value={kind}>
                  {t(`kind_${kind}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="ca-date">{t("date")}</Label>
          <Input
            id="ca-date"
            type="date"
            value={draft.date}
            onChange={(event) => setDraft({ ...draft, date: event.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="ca-quantity">{t("quantity")}</Label>
          <Input
            id="ca-quantity"
            inputMode="decimal"
            value={draft.quantity}
            onChange={(event) => setDraft({ ...draft, quantity: event.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="ca-price">{t("price")}</Label>
          <Input
            id="ca-price"
            inputMode="decimal"
            value={draft.price}
            onChange={(event) => setDraft({ ...draft, price: event.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="ca-fee">{t("fee")}</Label>
          <Input
            id="ca-fee"
            inputMode="decimal"
            value={draft.fee}
            onChange={(event) => setDraft({ ...draft, fee: event.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="ca-tax">{t("taxWithheld")}</Label>
          <Input
            id="ca-tax"
            inputMode="decimal"
            value={draft.taxWithheld}
            onChange={(event) => setDraft({ ...draft, taxWithheld: event.target.value })}
          />
        </div>
        <div className="flex items-end">
          <Button onClick={add}>
            <Plus aria-hidden /> {t("add")}
          </Button>
        </div>
        <div>
          <Label htmlFor="ca-market">{t("marketValue")}</Label>
          <Input
            id="ca-market"
            inputMode="decimal"
            value={market}
            onChange={(event) => setMarket(event.target.value)}
          />
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:col-span-2">
          <div>
            <dt className="text-caption text-muted-foreground">{t("quantity")}</dt>
            <dd className="tabular-nums">{position.quantity}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">{t("costBasis")}</dt>
            <dd className="tabular-nums">{money(position.costBasis)}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">{t("dividendsNet")}</dt>
            <dd className="tabular-nums">{money(position.dividendsNet)}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">{t("totalReturn")}</dt>
            <dd className="tabular-nums">{money(returns.total)}</dd>
          </div>
        </dl>
        <ul className="divide-y divide-border/60 sm:col-span-3">
          {events.map((event) => (
            <li
              key={event.id}
              className="flex items-center justify-between gap-2 py-2 text-footnote"
            >
              <span>
                {event.date} · {t(`kind_${event.kind}`)}
              </span>
              <span className="tabular-nums">
                {event.quantity} × {money(event.price)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Fold>
  );
}
