"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { DEFAULT_PET_COLOR } from "@/lib/chart-palettes";
import { PET_COLORS, PET_SIZES, PET_SKINS, type PetSettings } from "@/lib/pet";
import { Segmented } from "@/components/ui/segmented";
import { usePlan } from "@/hooks/use-plan";
import { PetFace } from "@/components/home/pet-face";

/** Name, color, size and skin of the pet, shown inline in Settings; each choice is saved for the whole household. */
export function PetCustomizer() {
  const t = useTranslations("pet");
  const tc = useTranslations("common");
  const { plan, update, loaded } = usePlan();
  const [draft, setDraft] = useState<PetSettings>(plan.pet);
  const [wasLoaded, setWasLoaded] = useState(loaded);
  if (loaded !== wasLoaded) {
    setWasLoaded(loaded);
    if (loaded) setDraft(plan.pet);
  } // take the stored pet once it loads
  const save = (next: PetSettings) => {
    setDraft(next);
    void update({ pet: next }).catch(() => toast.error(tc("saveFailed")));
  };
  const name = draft.name || t("defaultName");
  const swatch =
    "size-11 rounded-full ring-offset-2 ring-offset-background focus-visible:outline-2 focus-visible:outline-ring aria-checked:ring-2 aria-checked:ring-foreground";

  return (
    <div className="space-y-6">
      <div
        role="img"
        aria-label={t("artLabel", { name, mood: t("mood_happy") })}
        className="grid place-items-center"
      >
        <PetFace mood="happy" pet={draft} px={PET_SIZES[draft.size]} />
      </div>
      <label className="block space-y-2">
        <span className="block font-medium">{t("nameLabel")}</span>
        <input
          value={draft.name}
          placeholder={t("defaultName")}
          maxLength={24}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          onBlur={() => {
            const v = draft.name.trim();
            if (v !== plan.pet.name) save({ ...draft, name: v });
          }}
          className="min-h-11 w-full rounded-lg border border-border bg-background px-3"
        />
      </label>
      <div className="space-y-2">
        <span id="pet-color" className="block font-medium">
          {t("colorLabel")}
        </span>
        <div
          role="radiogroup"
          aria-labelledby="pet-color"
          className="flex flex-wrap items-center gap-3"
        >
          <button
            type="button"
            role="radio"
            aria-checked={!draft.color}
            aria-label={t("colorTheme")}
            onClick={() => save({ ...draft, color: "" })}
            className={`${swatch} bg-primary`}
          />
          {PET_COLORS.map((c, i) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={draft.color === c}
              aria-label={t(`color_${i + 1}`)}
              onClick={() => save({ ...draft, color: c })}
              className={swatch}
              style={{ background: c }}
            />
          ))}
          <label className="inline-flex min-h-11 items-center gap-2 text-footnote">
            <input
              type="color"
              value={draft.color || DEFAULT_PET_COLOR}
              onChange={(e) => setDraft({ ...draft, color: e.target.value })}
              onBlur={() => {
                if (draft.color !== plan.pet.color) save(draft);
              }}
              className="size-11 cursor-pointer rounded-full border border-border bg-transparent"
            />
            {t("colorCustom")}
          </label>
        </div>
      </div>
      <div className="space-y-2">
        <span className="block font-medium">{t("sizeLabel")}</span>
        <Segmented
          label={t("sizeLabel")}
          value={draft.size}
          onChange={(size) => save({ ...draft, size })}
          options={(Object.keys(PET_SIZES) as (keyof typeof PET_SIZES)[]).map((s) => ({
            value: s,
            label: t(`size_${s}`),
          }))}
        />
      </div>
      <div className="space-y-2">
        <span className="block font-medium">{t("skinLabel")}</span>
        <Segmented
          label={t("skinLabel")}
          value={draft.skin}
          onChange={(skin) => save({ ...draft, skin })}
          options={["", ...PET_SKINS].map((s) => ({ value: s, label: t(`skin_${s || "none"}`) }))}
        />
        <p className="text-caption text-muted-foreground">{t("skinHint")}</p>
      </div>
      <label className="block space-y-2">
        <span className="flex justify-between font-medium">
          {t("roundnessLabel")}
          <span className="tabular-nums text-muted-foreground">{draft.roundness ?? 50}</span>
        </span>
        {/* Live while dragging; saved once the hand lets go. */}
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={draft.roundness ?? 50}
          className="w-full accent-[var(--primary)]"
          onChange={(e) => setDraft({ ...draft, roundness: Number(e.target.value) })}
          onPointerUp={() => save(draft)}
          onKeyUp={() => save(draft)}
        />
        <span className="flex justify-between text-caption text-muted-foreground">
          <span>{t("roundnessSquare")}</span>
          <span>{t("roundnessRound")}</span>
        </span>
      </label>
      <p className="text-caption text-muted-foreground">{t("playHint")}</p>
    </div>
  );
}

/**
 * Colour and look of one Pip, controlled (the profile editor uses it for each person's own Pip).
 * @unfinished unused since a0a45cf (2026-11-21) removed its last caller; kept for the owner to decide
 */
export function PipPicker({
  value,
  onChange,
}: {
  value: Pick<PetSettings, "color" | "skin">;
  onChange: (v: Pick<PetSettings, "color" | "skin">) => void;
}) {
  const t = useTranslations("pet");
  const id = useId();
  const swatch =
    "size-11 rounded-full ring-offset-2 ring-offset-background focus-visible:outline-2 focus-visible:outline-ring aria-checked:ring-2 aria-checked:ring-foreground";
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <span id={id} className="block text-sm font-medium">
          {t("colorLabel")}
        </span>
        <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            role="radio"
            aria-checked={!value.color}
            aria-label={t("colorTheme")}
            onClick={() => onChange({ ...value, color: "" })}
            className={`${swatch} bg-primary`}
          />
          {PET_COLORS.map((c, i) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={value.color === c}
              aria-label={t(`color_${i + 1}`)}
              onClick={() => onChange({ ...value, color: c })}
              className={swatch}
              style={{ background: c }}
            />
          ))}
          <label className="inline-flex min-h-11 items-center gap-2 text-footnote">
            <input
              type="color"
              value={value.color || DEFAULT_PET_COLOR}
              onChange={(e) => onChange({ ...value, color: e.target.value })}
              className="size-11 cursor-pointer rounded-full border border-border bg-transparent"
            />
            {t("colorCustom")}
          </label>
        </div>
      </div>
      <div className="space-y-2">
        <span className="block text-sm font-medium">{t("skinLabel")}</span>
        <Segmented
          label={t("skinLabel")}
          value={value.skin}
          onChange={(skin) => onChange({ ...value, skin })}
          options={["", ...PET_SKINS].map((s) => ({ value: s, label: t(`skin_${s || "none"}`) }))}
        />
      </div>
    </div>
  );
}
