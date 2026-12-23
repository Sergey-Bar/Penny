"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Copy, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CardShell } from "@/components/home/card-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumberField } from "@/components/ui/number-field";
import { Segmented } from "@/components/ui/segmented";
import {
  addPersonLoan,
  addPersonLoanEvent,
  deletePersonLoan,
  deletePersonLoanEvent,
  getPersonLoans,
  getTransactions,
} from "@/lib/api";
import { addDays, israelToday } from "@/lib/dates";
import { shekels } from "@/lib/money";
import {
  PERSON_LOAN_DIRECTIONS,
  PERSON_LOAN_EVENT_KINDS,
  personLoanBalance,
  personLoanReminderText,
  type PersonLoanDirection,
  type PersonLoanEventKind,
} from "@/lib/person-loans";

const today = () => israelToday();

export function PrivateLoansCard() {
  const t = useTranslations("privateLoans");
  const locale = useLocale();
  const qc = useQueryClient();
  const money = (n: number) => shekels(Math.round(n), locale);
  const q = useQuery({ queryKey: ["person-loans"], queryFn: getPersonLoans });
  const recent = useQuery({
    queryKey: ["transactions", "private-loans"],
    queryFn: () =>
      getTransactions({
        from: addDays(today(), -120),
        to: today(),
        limit: 100,
        sort: "date",
        order: "desc",
      }),
  });
  const [draft, setDraft] = useState({
    person: "",
    direction: "lent" as PersonLoanDirection,
    principal: "0",
    startDate: today(),
    note: "",
  });
  const [eventDraft, setEventDraft] = useState<
    Record<
      number,
      {
        date: string;
        amount: string;
        kind: PersonLoanEventKind;
        transactionId: string;
        note: string;
      }
    >
  >({});
  const refresh = (data: Awaited<ReturnType<typeof getPersonLoans>>) => {
    qc.setQueryData(["person-loans"], data);
    void qc.invalidateQueries({ queryKey: ["assets"] });
  };
  const add = useMutation({
    mutationFn: addPersonLoan,
    onSuccess: (data) => {
      refresh(data);
      setDraft({ ...draft, person: "", principal: "0", note: "" });
      toast.success(t("saved"));
    },
    onError: () => toast.error(t("saveFailed")),
  });
  const addEvent = useMutation({
    mutationFn: addPersonLoanEvent,
    onSuccess: (data) => {
      refresh(data);
      toast.success(t("eventSaved"));
    },
    onError: () => toast.error(t("saveFailed")),
  });
  const remove = useMutation({
    mutationFn: deletePersonLoan,
    onSuccess: (data) => refresh(data),
    onError: () => toast.error(t("saveFailed")),
  });
  const removeEvent = useMutation({
    mutationFn: deletePersonLoanEvent,
    onSuccess: (data) => refresh(data),
    onError: () => toast.error(t("saveFailed")),
  });

  const draftValid = draft.person.trim().length > 0 && Number(draft.principal) > 0;
  const eventOf = (id: number) =>
    eventDraft[id] ?? {
      date: today(),
      amount: "0",
      kind: "repayment" as PersonLoanEventKind,
      transactionId: "",
      note: "",
    };
  const updateEvent = (id: number, patch: Partial<ReturnType<typeof eventOf>>) =>
    setEventDraft({ ...eventDraft, [id]: { ...eventOf(id), ...patch } });

  return (
    <CardShell id="private-loans" label={t("title")} className="scroll-mt-20">
      <p className="text-footnote text-pretty text-muted-foreground">{t("intro")}</p>
      {q.isError ? (
        <p role="alert" className="mt-4 text-sm">
          {t("loadFailed")}
        </p>
      ) : q.isPending ? (
        <p className="mt-4 text-sm text-muted-foreground">{t("loading")}</p>
      ) : q.data.loans.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="mt-4 divide-y divide-border/60">
          {q.data.loans.map((loan) => {
            const balance = personLoanBalance(loan);
            const form = eventOf(loan.id);
            return (
              <li key={loan.id} className="py-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {loan.person}{" "}
                      <span className="text-footnote font-normal text-muted-foreground">
                        · {t(`direction_${loan.direction}`)}
                      </span>
                    </p>
                    <p className="text-footnote text-muted-foreground">
                      {t("principalLine", {
                        amount: money(loan.principal),
                        date: loan.startDate,
                      })}
                    </p>
                    {loan.note && (
                      <p className="text-footnote text-pretty text-muted-foreground">{loan.note}</p>
                    )}
                  </div>
                  <div className="text-end">
                    <p className="font-semibold tabular-nums">
                      {t("outstanding", { amount: money(balance.outstanding) })}
                    </p>
                    {balance.overpaid > 0 && (
                      <p className="text-caption text-muted-foreground">
                        {t("overpaid", { amount: money(balance.overpaid) })}
                      </p>
                    )}
                    {loan.direction === "lent" && balance.outstanding > 0 && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t("remind", { name: loan.person })}
                        onClick={() => {
                          const body = personLoanReminderText(
                            loan,
                            balance.outstanding,
                            locale === "he" ? "he" : "en",
                          );
                          void navigator.clipboard
                            .writeText(body)
                            .then(() => toast.success(t("reminderCopied")))
                            .catch(() => toast.error(t("saveFailed")));
                        }}
                      >
                        <Copy className="size-4" aria-hidden />
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={t("remove", { name: loan.person })}
                      onClick={() => remove.mutate(loan.id)}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                </div>

                {loan.events.length > 0 && (
                  <ul className="mt-3 divide-y divide-border/60 text-footnote">
                    {loan.events.map((event) => (
                      <li key={event.id} className="flex items-center justify-between gap-2 py-1.5">
                        <span>
                          <span className="tabular-nums">{event.date}</span> ·{" "}
                          {t(`event_${event.kind}`)} · {money(event.amount)}
                          {event.transactionId != null && (
                            <span className="text-muted-foreground">
                              {" "}
                              · {t("linkedTransaction", { id: event.transactionId })}
                            </span>
                          )}
                        </span>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={t("removeEvent")}
                          onClick={() => removeEvent.mutate(event.id)}
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}

                <details className="mt-3">
                  <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full px-3 text-sm font-medium text-primary hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                    <Plus className="size-4" aria-hidden />
                    {t("addEvent")}
                  </summary>
                  <form
                    className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      addEvent.mutate({
                        loanId: loan.id,
                        date: form.date,
                        amount: Number(form.amount),
                        kind: form.kind,
                        transactionId: form.transactionId ? Number(form.transactionId) : null,
                        note: form.note || null,
                      });
                    }}
                  >
                    <div className="space-y-1">
                      <Label htmlFor={`pl-${loan.id}-date`}>{t("eventDate")}</Label>
                      <Input
                        id={`pl-${loan.id}-date`}
                        type="date"
                        value={form.date}
                        onChange={(e) => updateEvent(loan.id, { date: e.target.value })}
                      />
                    </div>
                    <NumberField
                      id={`pl-${loan.id}-amount`}
                      label={t("eventAmount")}
                      unit="₪"
                      value={Number(form.amount)}
                      onChange={(value) => updateEvent(loan.id, { amount: String(value) })}
                    />
                    <div className="space-y-1">
                      <span className="text-sm font-medium">{t("eventKind")}</span>
                      <Segmented
                        label={t("eventKind")}
                        value={form.kind}
                        onChange={(value) => updateEvent(loan.id, { kind: value })}
                        options={PERSON_LOAN_EVENT_KINDS.map((value) => ({
                          value,
                          label: t(`event_${value}`),
                        }))}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`pl-${loan.id}-txn`}>{t("eventTransaction")}</Label>
                      <select
                        id={`pl-${loan.id}-txn`}
                        className="min-h-11 w-full rounded-md border bg-background px-3 text-sm"
                        value={form.transactionId}
                        onChange={(e) => updateEvent(loan.id, { transactionId: e.target.value })}
                      >
                        <option value="">{t("eventNoTransaction")}</option>
                        {(recent.data?.transactions ?? []).map((txn) => (
                          <option key={txn.id} value={txn.id}>
                            {txn.date.slice(0, 10)} · {txn.description} ·{" "}
                            {money(Math.abs(txn.chargedAmount))}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-end">
                      <Button type="submit" size="sm" disabled={addEvent.isPending}>
                        {t("addEvent")}
                      </Button>
                    </div>
                  </form>
                </details>
              </li>
            );
          })}
        </ul>
      )}
      <details className="group/add mt-4">
        <summary className="press inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full bg-muted px-4 text-sm font-medium hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring group-open/add:hidden [&::-webkit-details-marker]:hidden">
          <Plus className="size-4" aria-hidden />
          {t("add")}
        </summary>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1">
            <Label htmlFor="pl-person">{t("person")}</Label>
            <Input
              id="pl-person"
              maxLength={80}
              value={draft.person}
              onChange={(e) => setDraft({ ...draft, person: e.target.value })}
              placeholder={t("personPlaceholder")}
            />
          </div>
          <div className="space-y-1">
            <span className="text-sm font-medium">{t("direction")}</span>
            <Segmented
              label={t("direction")}
              value={draft.direction}
              onChange={(value) => setDraft({ ...draft, direction: value })}
              options={PERSON_LOAN_DIRECTIONS.map((value) => ({
                value,
                label: t(`direction_${value}`),
              }))}
            />
          </div>
          <NumberField
            id="pl-principal"
            label={t("principal")}
            unit="₪"
            value={Number(draft.principal)}
            onChange={(value) => setDraft({ ...draft, principal: String(value) })}
          />
          <div className="space-y-1">
            <Label htmlFor="pl-date">{t("startDate")}</Label>
            <Input
              id="pl-date"
              type="date"
              value={draft.startDate}
              onChange={(e) => setDraft({ ...draft, startDate: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="pl-note">{t("note")}</Label>
            <Input
              id="pl-note"
              maxLength={500}
              value={draft.note}
              onChange={(e) => setDraft({ ...draft, note: e.target.value })}
              placeholder={t("notePlaceholder")}
            />
          </div>
        </div>
        <Button
          className="mt-3"
          size="sm"
          disabled={!draftValid || add.isPending}
          onClick={() =>
            add.mutate({
              person: draft.person,
              direction: draft.direction,
              principal: Number(draft.principal),
              currency: "ILS",
              startDate: draft.startDate,
              note: draft.note || null,
            })
          }
        >
          <Plus className="size-4" aria-hidden />
          {t("add")}
        </Button>
      </details>
      <p className="mt-4 text-caption text-pretty text-muted-foreground">{t("hint")}</p>
    </CardShell>
  );
}
