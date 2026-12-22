"use client";

import { QueryState } from "@/components/ui/data-state";

/** Before any money arrives: the one step that matters, with nothing beside it that says the same. */
export function FreshHome({ cardOnly }: { cardOnly?: boolean }) {
  return (
    <div data-tour="home" className={cardOnly ? "" : "mx-auto w-full max-w-md md:max-w-2xl"}>
      <QueryState page>{null}</QueryState>
    </div>
  );
}
