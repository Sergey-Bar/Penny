"use client";

import { QueryState } from "@/components/ui/data-state";

export function FreshHome({ cardOnly, extra }: { cardOnly?: boolean; extra?: React.ReactNode }) {
  return (
    <div className={cardOnly ? "" : "mx-auto w-full max-w-md space-y-4 md:max-w-2xl"}>
      <QueryState page>{null}</QueryState>
      {extra}
    </div>
  );
}
