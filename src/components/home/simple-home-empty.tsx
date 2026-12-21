"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { QueryState } from "@/components/ui/data-state";

export function FreshHome({ cardOnly, extra }: { cardOnly?: boolean; extra?: React.ReactNode }) {
  return (
    <div className={cardOnly ? "" : "mx-auto w-full max-w-md space-y-4 md:max-w-2xl"}>
      <QueryState page>{null}</QueryState>
      {extra}
    </div>
  );
}

export function QuickAddLine() {
  const tManual = useTranslations("manualTxn");
  return (
    <div className="mb-1 flex items-center justify-end md:hidden">
      <Link
        href="/transactions?add=1"
        className="tap-target inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 text-footnote font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Plus className="size-4" aria-hidden />
        {tManual("addTitle")}
      </Link>
    </div>
  );
}
