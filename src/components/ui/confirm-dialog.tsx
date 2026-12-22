"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Short heading; defaults to the common confirm label. */
  title?: string;
  /** The question or consequence, read under the heading. */
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
}

/** A branded, accessible replacement for window.confirm, built on the shared Dialog. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive = false,
  busy = false,
  onConfirm,
}: ConfirmDialogProps) {
  const t = useTranslations("common");
  return (
    <Dialog open={open} onOpenChange={(next) => onOpenChange(next)}>
      <DialogContent data-testid="confirm-dialog">
        <DialogHeader>
          <DialogTitle>{title ?? t("confirm")}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <DialogFooter>
          {/* A destructive action starts on Cancel so Enter cannot delete by accident. */}
          <Button
            variant="outline"
            autoFocus={destructive}
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            {cancelLabel ?? t("cancel")}
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={busy}
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
          >
            {confirmLabel ?? (destructive ? t("delete") : t("confirm"))}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface PromptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  label?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  required?: boolean;
  maxLength?: number;
  onConfirm: (value: string) => void;
}

function PromptBody({
  title,
  description,
  label,
  defaultValue,
  placeholder,
  confirmLabel,
  cancelLabel,
  busy = false,
  required = true,
  maxLength,
  onConfirm,
  onClose,
}: Omit<PromptDialogProps, "open" | "onOpenChange"> & { onClose: () => void }) {
  const t = useTranslations("common");
  const [value, setValue] = React.useState(defaultValue ?? "");
  const trimmed = value.trim();
  const canSubmit = !busy && (!required || trimmed.length > 0);
  return (
    <DialogContent data-testid="prompt-dialog">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
      </DialogHeader>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSubmit) return;
          onConfirm(trimmed);
          onClose();
        }}
      >
        <Input
          autoFocus
          aria-label={label ?? title}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={placeholder}
          required={required}
          maxLength={maxLength}
        />
        <DialogFooter className="mt-4">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            {cancelLabel ?? t("cancel")}
          </Button>
          <Button type="submit" disabled={!canSubmit}>
            {confirmLabel ?? t("save")}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

/** A branded, accessible replacement for window.prompt with focus trap, Esc and RTL support. */
export function PromptDialog({ open, onOpenChange, ...props }: PromptDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => onOpenChange(next)}>
      <PromptBody key={open ? "open" : "closed"} {...props} onClose={() => onOpenChange(false)} />
    </Dialog>
  );
}
