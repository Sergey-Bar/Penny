"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { createV3Asset } from "@/lib/api/v3";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function AssetForm() {
  const t = useTranslations("assetForm");
  const q = useTranslations("offlineQueue");
  const router = useRouter();
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [liability, setLiability] = useState(false);
  const [saving, setSaving] = useState(false);
  const valid = name.trim().length > 0 && /^\d+(?:\.\d{1,2})?$/.test(value);

  const submit = async () => {
    if (!valid || saving) return;
    setSaving(true);
    try {
      const result = await createV3Asset({
        name: name.trim(),
        value,
        isLiability: liability,
      });
      toast.success(result.queued ? q("queued") : t("created"));
      setName("");
      setValue("");
      setLiability(false);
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
          <span>{t("value")}</span>
          <Input
            inputMode="decimal"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        </label>
        <label className="flex items-end gap-2 pb-2 text-sm">
          <input
            type="checkbox"
            className="size-4"
            checked={liability}
            onChange={(event) => setLiability(event.target.checked)}
          />
          <span>{t("liability")}</span>
        </label>
        <div className="flex items-end">
          <Button onClick={() => void submit()} disabled={!valid || saving}>
            {t("add")}
          </Button>
        </div>
      </div>
    </section>
  );
}
