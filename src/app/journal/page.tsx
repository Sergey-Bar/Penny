"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getPreference, putPreference } from "@/lib/api";
import {
  journalDue,
  journalSummary,
  parseJournal,
  type JournalEntry,
} from "@/lib/decision-journal";
import { israelToday } from "@/lib/dates";

const today = () => israelToday();

export default function JournalPage() {
  const t = useTranslations("journal");
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["journal"], queryFn: () => getPreference("journal") });
  const saved = useMemo(() => parseJournal(query.data?.value), [query.data]);
  const [optimistic, setOptimistic] = useState<JournalEntry[] | null>(null);
  const entries = optimistic ?? saved;
  const [draft, setDraft] = useState({
    title: "",
    choice: "",
    alternatives: "",
    expected: "",
    reviewOn: "",
  });
  const [actual, setActual] = useState<Record<string, string>>({});

  const save = useMutation({
    mutationFn: (next: JournalEntry[]) => putPreference("journal", next, query.data?.revision ?? 0),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["journal"] });
      setOptimistic(null);
      toast.success(t("saved"));
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const persist = (next: JournalEntry[]) => {
    setOptimistic(next);
    save.mutate(next);
  };

  const add = () => {
    if (!draft.title.trim() || !draft.choice.trim() || !draft.reviewOn) return;
    persist([
      {
        id: crypto.randomUUID(),
        title: draft.title.trim(),
        choice: draft.choice.trim(),
        alternatives: draft.alternatives.trim(),
        expected: draft.expected.trim(),
        reviewOn: draft.reviewOn,
        createdAt: today(),
      },
      ...entries,
    ]);
    setDraft({ title: "", choice: "", alternatives: "", expected: "", reviewOn: "" });
  };

  const review = (entry: JournalEntry) => {
    const actualText = actual[entry.id]?.trim();
    if (!actualText) return;
    persist(
      entries.map((row) =>
        row.id === entry.id ? { ...row, actual: actualText, reviewedAt: today() } : row,
      ),
    );
  };

  const summary = journalSummary(entries, today());

  return (
    <AppShell>
      <PageHeader title={t("title")} meta={t("meta", { due: summary.due, total: summary.total })} />
      <div className="mx-auto w-full max-w-3xl space-y-5 px-4 pb-10 pt-3 md:px-6 lg:px-8">
        <section className="rounded-2xl border border-border bg-card p-4">
          <h2 className="font-semibold text-strong">{t("newDecision")}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="journal-title">{t("fieldTitle")}</Label>
              <Input
                id="journal-title"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="journal-choice">{t("fieldChoice")}</Label>
              <Input
                id="journal-choice"
                value={draft.choice}
                onChange={(e) => setDraft({ ...draft, choice: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="journal-alternatives">{t("fieldAlternatives")}</Label>
              <Input
                id="journal-alternatives"
                value={draft.alternatives}
                onChange={(e) => setDraft({ ...draft, alternatives: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="journal-expected">{t("fieldExpected")}</Label>
              <Input
                id="journal-expected"
                value={draft.expected}
                onChange={(e) => setDraft({ ...draft, expected: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="journal-review">{t("fieldReview")}</Label>
              <Input
                id="journal-review"
                type="date"
                dir="ltr"
                value={draft.reviewOn}
                onChange={(e) => setDraft({ ...draft, reviewOn: e.target.value })}
              />
            </div>
            <Button
              className="self-end"
              onClick={add}
              disabled={save.isPending || !draft.title || !draft.choice || !draft.reviewOn}
            >
              {t("add")}
            </Button>
          </div>
        </section>

        {entries.length === 0 ? (
          <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
            {t("empty")}
          </p>
        ) : (
          <ul className="space-y-3">
            {entries.map((entry) => (
              <li key={entry.id} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-semibold text-strong">{entry.title}</h2>
                  <span
                    className={
                      journalDue(entry, today())
                        ? "text-xs font-medium text-[var(--status-heads-up)]"
                        : "text-xs text-muted-foreground"
                    }
                  >
                    {entry.reviewedAt
                      ? t("reviewed", { date: entry.reviewedAt })
                      : journalDue(entry, today())
                        ? t("due", { date: entry.reviewOn })
                        : t("reviewOn", { date: entry.reviewOn })}
                  </span>
                </div>
                <p className="mt-1 text-sm">{entry.choice}</p>
                {entry.alternatives && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("alternatives", { text: entry.alternatives })}
                  </p>
                )}
                {entry.expected && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("expected", { text: entry.expected })}
                  </p>
                )}
                {entry.actual ? (
                  <p className="mt-2 text-sm">{t("actual", { text: entry.actual })}</p>
                ) : (
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <Label htmlFor={`actual-${entry.id}`}>{t("fieldActual")}</Label>
                      <Input
                        id={`actual-${entry.id}`}
                        value={actual[entry.id] ?? ""}
                        onChange={(e) => setActual({ ...actual, [entry.id]: e.target.value })}
                      />
                    </div>
                    <Button
                      variant="outline"
                      onClick={() => review(entry)}
                      disabled={save.isPending || !actual[entry.id]?.trim()}
                    >
                      {t("recordOutcome")}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
