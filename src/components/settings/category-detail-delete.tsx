"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { AlertTriangle, Trash2, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { deleteCategory } from "@/lib/api";
import { translateCategoryName } from "@/lib/i18n-data";
import type { Category } from "@/lib/types";

function parseDeleteCategoryError(message: string): string[] | null {
  try {
    const body = JSON.parse(message) as {
      error?: string;
      children?: { name: string }[];
    };
    if (body.error === "has-children" && body.children?.length) {
      return body.children.map((c) => c.name);
    }
  } catch {
    /* not JSON */
  }
  return null;
}

export function DeleteCategorySection({
  category,
  transactionCount,
  isParentGroup,
  childCategories,
  onDeleted,
}: {
  category: Category;
  transactionCount: number;
  isParentGroup: boolean;
  childCategories: Category[];
  onDeleted: () => void;
}) {
  const t = useTranslations("settings.categories");
  const tCommon = useTranslations("common");
  const tCat = useTranslations("categoriesSeeded");
  const localized = (name: string) => translateCategoryName(name, tCat);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const mutation = useMutation({
    mutationFn: () => deleteCategory(category.id),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["categories"] });
      void queryClient.invalidateQueries({ queryKey: ["summary"] });
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      toast.success(t("deletedToast", { count: result.unassignedTransactionCount }));
      setOpen(false);
      onDeleted();
    },
    onError: (err: Error) => {
      const names =
        parseDeleteCategoryError(err.message)?.map(localized) ??
        (childCategories.length > 0 ? childCategories.map((c) => localized(c.name)) : null);
      if (names && names.length > 0) {
        toast.error(t("deleteHasChildrenNamed", { names: names.join(", ") }));
      } else if (err.message.includes("has-children") || err.message.includes("409")) {
        toast.error(t("deleteHasChildren"));
      } else {
        toast.error(t("deleteFailed"));
      }
    },
  });

  return (
    <>
      <section className="rounded-xl border border-destructive/30 bg-destructive/5 p-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium">{t("deleteTitle")}</div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {isParentGroup ? t("deleteParentHint") : t("deleteHint")}
            </p>
            {isParentGroup && childCategories.length > 0 ? (
              <ul className="mt-2 list-disc space-y-0.5 ps-4 text-xs text-foreground/80">
                {childCategories.map((child) => (
                  <li key={child.id}>{localized(child.name)}</li>
                ))}
              </ul>
            ) : null}
            <IconButton
              showLabel
              label={t("deleteButton")}
              variant="destructive"
              className="mt-3"
              onClick={() => setOpen(true)}
              disabled={isParentGroup}
            >
              <Trash2 className="size-4" aria-hidden />
            </IconButton>
          </div>
        </div>
      </section>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("confirmDeleteTitle", { name: localized(category.name) })}</DialogTitle>
            <DialogDescription>
              {t("confirmDeleteDescription", { count: transactionCount })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <IconButton label={tCommon("cancel")} variant="outline" onClick={() => setOpen(false)}>
              <X className="size-4" aria-hidden />
            </IconButton>
            <IconButton
              showLabel
              label={mutation.isPending ? tCommon("deleting") : t("deleteButton")}
              variant="destructive"
              onClick={() => mutation.mutate()}
              disabled={mutation.isPending}
            >
              <Trash2 className="size-4" aria-hidden />
            </IconButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
