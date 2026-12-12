"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CATEGORY_COLORS } from "@/components/settings/new-category-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateCategoryLook } from "@/lib/api";
import { translateCategoryName } from "@/lib/i18n-data";
import type { Category } from "@/lib/types";

/** Name and colour: saved when the field loses focus (or on Enter), and each swatch saves on tap. */
export function LookSection({ category }: { category: Category }) {
  const td = useTranslations("settings.categoryDetail");
  const tCat = useTranslations("categoriesSeeded");
  const queryClient = useQueryClient();
  const shown = translateCategoryName(category.name, tCat);
  const [name, setName] = useState(shown);
  const mutation = useMutation({
    mutationFn: (fields: { name?: string; color?: string }) =>
      updateCategoryLook(category.id, fields),
    onSuccess: () => {
      ["categories", "summary", "budgets", "overview"].forEach(
        (k) => void queryClient.invalidateQueries({ queryKey: [k] }),
      );
      toast.success(td("lookSaved"));
    },
    onError: (err: Error) => {
      setName(shown);
      toast.error(err.message.includes("duplicate") ? td("nameTaken") : td("lookFailed"));
    },
  });
  const saveName = () => {
    const next = name.trim();
    if (!next) {
      setName(shown);
      return;
    }
    if (next !== shown) mutation.mutate({ name: next });
  };
  return (
    <section className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor={`cat-name-${category.id}`}>{td("nameLabel")}</Label>
        <Input
          id={`cat-name-${category.id}`}
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          onBlur={saveName}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              (e.target as HTMLInputElement).blur();
            }
          }}
        />
      </div>
      <div role="radiogroup" aria-label={td("colorLabel")} className="flex flex-wrap gap-2">
        {CATEGORY_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={category.color.toLowerCase() === c.toLowerCase()}
            aria-label={c}
            onClick={() => mutation.mutate({ color: c })}
            className="grid size-8 place-items-center rounded-full ring-offset-2 ring-offset-background focus-visible:outline-2 focus-visible:outline-ring aria-checked:ring-2 aria-checked:ring-foreground"
            style={{ background: c }}
          />
        ))}
      </div>
    </section>
  );
}
