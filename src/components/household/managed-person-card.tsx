"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createManagedPerson, getManagedPeople } from "@/lib/api";

/** A parent's money under a continuing power of attorney, with the POA reminder and yearly report. */
export function ManagedPersonCard() {
  const t = useTranslations("householdHub.managed");
  const qc = useQueryClient();
  const people = useQuery({ queryKey: ["managed-people"], queryFn: getManagedPeople });
  const [form, setForm] = useState({
    personName: "",
    poaDate: "",
    poaStatus: "pending",
    reviewDate: "",
  });
  const create = useMutation({
    mutationFn: () =>
      createManagedPerson({
        personName: form.personName,
        poaDate: form.poaDate || undefined,
        poaStatus: form.poaStatus,
        reviewDate: form.reviewDate || undefined,
      }),
    onSuccess: async () => {
      setForm({ personName: "", poaDate: "", poaStatus: "pending", reviewDate: "" });
      await qc.invalidateQueries({ queryKey: ["managed-people"] });
      toast.success(t("created"));
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <h2 className="font-semibold text-strong">{t("title")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("hint")}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-4">
        <label className="grid gap-1 text-sm sm:col-span-2">
          {t("person")}
          <Input
            value={form.personName}
            onChange={(event) => setForm({ ...form, personName: event.target.value })}
          />
        </label>
        <label className="grid gap-1 text-sm">
          {t("poaDate")}
          <Input
            type="date"
            value={form.poaDate}
            onChange={(event) => setForm({ ...form, poaDate: event.target.value })}
          />
        </label>
        <label className="grid gap-1 text-sm">
          {t("poaStatus")}
          <select
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            value={form.poaStatus}
            onChange={(event) => setForm({ ...form, poaStatus: event.target.value })}
          >
            {["none", "pending", "active", "expired"].map((status) => (
              <option key={status} value={status}>
                {t(`status_${status}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm sm:col-span-2">
          {t("reviewDate")}
          <Input
            type="date"
            value={form.reviewDate}
            onChange={(event) => setForm({ ...form, reviewDate: event.target.value })}
          />
        </label>
        <div className="flex items-end sm:col-span-2">
          <Button
            type="button"
            disabled={!form.personName.trim() || create.isPending}
            onClick={() => create.mutate()}
          >
            {create.isPending ? t("creating") : t("create")}
          </Button>
        </div>
      </div>
      <ul className="mt-3 divide-y divide-border/60">
        {(people.data?.people ?? []).map((person) => (
          <li key={person.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{person.personName}</span>
              <span className="block text-caption text-muted-foreground">
                {t(`status_${person.poaStatus}`)}
                {person.reminder.due ? ` · ${t(`reminder_${person.reminder.reason}`)}` : ""}
              </span>
            </span>
            <a
              className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-primary hover:underline"
              href={`/api/managed/${person.id}/report`}
            >
              <Download className="size-4" aria-hidden /> {t("report")}
            </a>
          </li>
        ))}
      </ul>
      {(people.data?.people ?? []).length === 0 && (
        <p className="mt-2 text-sm text-muted-foreground">{t("empty")}</p>
      )}
    </section>
  );
}
