"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api/core";
import { renameTransactionCard } from "@/lib/api/transactions";
import { translateProviderName } from "@/lib/i18n-data";
import type { TransactionCard } from "@/lib/types";

export function CardFilter({
  cards,
  value,
  onChange,
  canEdit,
}: {
  cards: TransactionCard[];
  value?: number;
  onChange: (id?: number) => void;
  canEdit: boolean;
}) {
  const t = useTranslations("transactions");
  const banks = useTranslations("banks");
  const current = cards.find((c) => c.id === value);
  if (!cards.length && !value) return null;
  const label = (card: TransactionCard) =>
    [
      translateProviderName(card.provider, card.provider, banks),
      card.last4 ? `\u2066${card.last4}\u2069` : `#${card.id}`,
      card.currency,
      card.nickname,
    ]
      .filter(Boolean)
      .join(" · ");
  return (
    <div className="flex min-w-0 max-w-full items-center gap-1">
      <select
        className="h-9 min-w-0 max-sm:h-11 max-w-64 rounded-lg border border-input bg-background px-2 text-sm"
        aria-label={t("filterCard")}
        value={value ?? ""}
        onChange={(event) => onChange(Number(event.target.value) || undefined)}
      >
        <option value="">{t("allCards")}</option>
        {value && !current && (
          <option disabled value={value}>
            {t("filterCard")}
          </option>
        )}
        {cards.map((card) => (
          <option key={card.id} value={card.id}>
            {label(card)}
          </option>
        ))}
      </select>
      {canEdit && current && <RenameCard key={current.id} card={current} label={label(current)} />}
    </div>
  );
}

function RenameCard({ card, label }: { card: TransactionCard; label: string }) {
  const t = useTranslations("transactions");
  const c = useTranslations("common");
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [previous, setPrevious] = useState(card.nickname);
  const [draft, setDraft] = useState(card.nickname);
  function loadNickname() {
    setPrevious(card.nickname);
    setDraft(card.nickname);
    setConflict(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!saving) {
          if (next) loadNickname();
          setOpen(next);
        }
      }}
    >
      <DialogTrigger className="inline-flex h-9 shrink-0 items-center whitespace-nowrap gap-1 rounded-lg border px-2 text-sm">
        <Pencil className="size-4" aria-hidden />
        {t("cardNickname")}
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("cardNickname")}</DialogTitle>
          <DialogDescription>
            <bdi>{label}</bdi>
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (saving || conflict) return;
            const nickname = draft.trim();
            setSaving(true);
            try {
              await renameTransactionCard({ ...card, nickname: previous }, nickname);
              setOpen(false);
              toast.success(c("saved"));
              void qc.invalidateQueries({ queryKey: ["transactions"] });
            } catch (error) {
              if (error instanceof ApiError && error.status === 409) {
                setConflict(true);
                await qc.invalidateQueries({ queryKey: ["transactions"] });
              } else {
                toast.error(c("saveFailed"));
              }
            } finally {
              setSaving(false);
            }
          }}
        >
          <Input
            dir="auto"
            name="nickname"
            aria-label={t("cardNickname")}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            readOnly={saving || conflict}
            maxLength={40}
          />
          <p className="text-sm text-muted-foreground">{t("cardNicknameHint")}</p>
          {conflict && (
            <div className="space-y-2">
              <p role="alert">{t("cardNicknameConflict")}</p>
              <Button type="button" variant="outline" disabled={saving} onClick={loadNickname}>
                {t("reloadNickname")}
              </Button>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setOpen(false)}>
              {c("cancel")}
            </Button>
            <Button type="submit" disabled={saving || conflict}>
              {c("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
