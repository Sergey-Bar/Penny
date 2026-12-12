"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { pip } from "@/lib/pip-bus";
import { PetFace } from "@/components/home/pet-face";
import { PetSheet } from "@/components/home/pet-sheet";
import { usePet, type PetState } from "@/components/home/pet-card-hooks";

/** Pip, small and live (its eyes follow the pointer), with its badge and sheet: in the sidebar footer on desktop, next to the menu button in the page header on phones, so it never covers content. */
export function PetMini({ inSidebar }: { inSidebar?: boolean }) {
  const p = usePet();
  const [open, setOpen] = useState(false);
  if (!p) return null;
  const pet = (
    <>
      <PetButton
        p={p}
        px={inSidebar ? 44 : 34}
        onOpen={() => setOpen(true)}
        mini={inSidebar ? "lg" : "sm"}
      />
      <PetSheet p={p} open={open} onOpenChange={setOpen} />
    </>
  );
  return (
    <div className={inSidebar ? "hidden justify-center py-1 md:flex" : "flex md:hidden"}>{pet}</div>
  );
}

function PetButton({
  p,
  px,
  onOpen,
  mini,
}: {
  p: PetState;
  px: number;
  onOpen: () => void;
  mini?: "lg" | "sm";
}) {
  const t = useTranslations("pet");
  const name = p.pet.name || t("defaultName");
  const n = p.count;
  const label = `${t("artLabel", { name, mood: t(`mood_${p.mood}`) })}${n ? `. ${t("badge", { n })}` : ""}`;
  return (
    <button
      type="button"
      onClick={() => {
        pip({ kind: "play", action: "love" });
        onOpen();
      }}
      onDoubleClick={() => pip({ kind: "play", action: "random" })}
      aria-haspopup="dialog"
      aria-label={label}
      className={`relative grid place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${mini === "lg" ? "size-14 bg-card/90 shadow-lg ring-1 ring-border backdrop-blur" : mini ? "size-11" : ""}`}
    >
      <PetFace mood={p.mood} pet={p.pet} px={px} />
      {n > 0 && (
        <span
          aria-hidden
          dir="ltr"
          className={`absolute -end-1 -top-1 grid place-items-center rounded-full bg-primary font-semibold text-primary-foreground tabular-nums shadow ${mini ? "min-w-5 px-1 text-caption" : "min-w-7 px-1.5 py-0.5 text-footnote"}`}
        >
          {n > 9 ? "9+" : n}
        </span>
      )}
    </button>
  );
}
