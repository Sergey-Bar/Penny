"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { createV3Goal } from "@/lib/api/v3";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function GoalForm() {
  const t = useTranslations("goalForm");
  const q = useTranslations("offlineQueue");
  const router = useRouter();
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [date, setDate] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!name.trim() || !/^\d+(?:\.\d{1,2})?$/.test(target) || Number(target) <= 0 || saving)
      return;
    setSaving(true);
    try {
      const result = await createV3Goal({
        name: name.trim(),
        targetAmount: target,
        targetDate: date || null,
      });
      toast.success(result.queued ? q("queued") : t("created"));
      setName("");
      setTarget("");
      setDate("");
      router.refresh();
    } catch {
      toast.error(t("failed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          <span>{t("name")}</span>
          <Input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          <span>{t("target")}</span>
          <Input
            inputMode="decimal"
            value={target}
            onChange={(event) => setTarget(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          <span>{t("date")}</span>
          <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
        <div className="flex items-end">
          <Button onClick={() => void submit()} disabled={!name.trim()}>
            {t("add")}
          </Button>
        </div>
      </div>
    </section>
  );
}
