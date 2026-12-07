"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Camera, Check, Shuffle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AVATAR_COLORS, avatarArtId } from "@/lib/profile-avatar";
import {
  AVATAR_CATEGORIES,
  AVATAR_GALLERY,
  galleryCategories,
  surpriseAvatar,
  type AvatarCategory,
} from "@/lib/avatar-gallery";
import { cn } from "@/lib/utils";
import { AvatarArt } from "./avatar-art";
import { ProfileAvatar } from "./profile-avatar";

export type AvatarDraft = { emoji: string | null; color: string | null; photo: string | null };

/** Squares and shrinks a picked image to 192px JPEG in the browser, so the stored picture stays small. */
async function toAvatarPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  canvas
    .getContext("2d")!
    .drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      192,
      192,
    );
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

const categoryChip =
  "inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring";

/** The profile picture: a photo, a gallery tile, or the generated face. Shared by Profiles and onboarding. */
export function AvatarEditor({
  id,
  name,
  value,
  onChange,
}: {
  id: number;
  name: string;
  value: AvatarDraft;
  onChange: (v: AvatarDraft) => void;
}) {
  const t = useTranslations("profiles.avatar");
  const input = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<"gallery" | "photo">(value.photo ? "photo" : "gallery");
  const [category, setCategory] = useState<AvatarCategory>("animals");
  const [hover, setHover] = useState<string | null>(null);

  const selected = avatarArtId(value.emoji);
  const previewEmoji = hover ? `@${hover}` : value.emoji;
  const previewPhoto = hover ? null : value.photo;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    try {
      const photo = await toAvatarPhoto(file);
      if (photo.length > 300_000) {
        toast.error(t("photoTooLarge"));
        return;
      }
      onChange({ ...value, photo, emoji: null });
      setTab("photo");
    } catch {
      toast.error(t("photoFailed"));
    }
  };

  const tiles = AVATAR_GALLERY.filter((item) => item.category === category);

  return (
    <div className="space-y-5">
      <div className="flex flex-col items-center gap-3">
        <div
          className="rounded-[26%] p-1 ring-1 ring-border"
          onPointerEnter={() => hover && setHover(null)}
        >
          <ProfileAvatar
            profile={{
              id,
              name,
              avatarEmoji: previewEmoji,
              avatarColor: value.color,
              avatarPhoto: previewPhoto,
            }}
            className="size-28 text-5xl sm:size-32"
          />
        </div>
        <p className="max-w-full truncate text-lg font-semibold tracking-tight">
          {name.trim() || t("namePlaceholder")}
        </p>
        <div className="flex flex-wrap justify-center gap-1 rounded-full bg-muted p-1">
          <button
            type="button"
            aria-pressed={tab === "gallery"}
            onClick={() => setTab("gallery")}
            className={`min-h-9 rounded-full px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
              tab === "gallery" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
            }`}
          >
            {t("galleryTab")}
          </button>
          <button
            type="button"
            aria-pressed={tab === "photo"}
            onClick={() => setTab("photo")}
            className={`min-h-9 rounded-full px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
              tab === "photo" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
            }`}
          >
            {t("photoTab")}
          </button>
        </div>
      </div>

      {tab === "gallery" ? (
        <div className="space-y-3">
          <div
            className="flex flex-wrap justify-center gap-1.5"
            role="tablist"
            aria-label={t("categories")}
          >
            {AVATAR_CATEGORIES.map((entry) => {
              const active = category === entry;
              const count = galleryCategories().find((c) => c.id === entry)?.count ?? 0;
              return (
                <button
                  key={entry}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setCategory(entry);
                    setHover(null);
                  }}
                  className={`${categoryChip} ${
                    active
                      ? "border-primary bg-primary/10 text-strong"
                      : "border-border bg-card text-muted-foreground hover:bg-hover hover:text-foreground"
                  }`}
                >
                  {t(`category_${entry}`)}
                  <span className="ms-1 text-caption tabular-nums opacity-70">{count}</span>
                </button>
              );
            })}
          </div>

          <div
            role="radiogroup"
            aria-label={t("choose")}
            className="grid grid-cols-4 gap-2 sm:grid-cols-6"
          >
            {tiles.map((item) => {
              const active = selected === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={t(item.labelKey)}
                  onClick={() => {
                    onChange({ ...value, emoji: `@${item.id}`, photo: null });
                    setHover(null);
                  }}
                  onPointerEnter={() => setHover(item.id)}
                  onPointerLeave={() => setHover(null)}
                  onFocus={() => setHover(item.id)}
                  onBlur={() => setHover(null)}
                  className={cn(
                    "relative aspect-square rounded-[26%] p-0.5 outline-none transition-transform focus-visible:outline-2 focus-visible:outline-ring",
                    active
                      ? "ring-2 ring-primary ring-offset-2 ring-offset-background"
                      : "hover:scale-[1.04]",
                  )}
                >
                  <AvatarArt id={item.id} className="size-full" />
                  {active && (
                    <span className="absolute -end-1 -top-1 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm">
                      <Check className="size-3" aria-hidden />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                const item = surpriseAvatar();
                setCategory(item.category);
                onChange({ ...value, emoji: `@${item.id}`, photo: null });
              }}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border px-4 text-sm font-medium hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Shuffle className="size-4" aria-hidden />
              {t("surprise")}
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...value, emoji: null, photo: null })}
              className="inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Trash2 className="size-4" aria-hidden />
              {t("remove")}
            </button>
          </div>

          {!value.photo && !selected && (
            <div
              role="radiogroup"
              aria-label={t("color")}
              className="flex flex-wrap justify-center gap-2"
            >
              {AVATAR_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  role="radio"
                  aria-checked={value.color === color}
                  aria-label={color}
                  onClick={() => onChange({ ...value, color })}
                  className="size-8 rounded-full ring-offset-2 ring-offset-background focus-visible:outline-2 focus-visible:outline-ring aria-checked:ring-2 aria-checked:ring-foreground"
                  style={{ background: color }}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <input
            ref={input}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(event) => {
              void pick(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 text-sm font-medium hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Camera className="size-4" aria-hidden />
              {value.photo ? t("changePhoto") : t("uploadPhoto")}
            </button>
            {value.photo && (
              <button
                type="button"
                onClick={() => onChange({ ...value, photo: null })}
                className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Trash2 className="size-4" aria-hidden />
                {t("removePhoto")}
              </button>
            )}
          </div>
          <p className="text-center text-footnote text-muted-foreground">{t("photoHint")}</p>
        </div>
      )}
    </div>
  );
}
