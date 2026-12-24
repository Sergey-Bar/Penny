"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Check, SlidersHorizontal } from "lucide-react";

const ACTION =
  "press group grid min-w-16 justify-items-center gap-2 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";

/** One round action under the balance: an icon in a circle with its name below. */
function Action({
  label,
  icon,
  badge,
  ...target
}: {
  label: string;
  icon: React.ReactNode;
  badge?: number;
} & ({ href: string } | { onClick: () => void; expanded: boolean })) {
  const body = (
    <>
      <span className="hero-circle">
        {icon}
        {badge ? (
          <span className="hero-badge" dir="ltr">
            {badge}
          </span>
        ) : null}
      </span>
      <span className="text-footnote font-medium">{label}</span>
    </>
  );
  return "href" in target ? (
    <Link href={target.href} className={ACTION}>
      {body}
    </Link>
  ) : (
    <button
      type="button"
      onClick={target.onClick}
      aria-expanded={target.expanded}
      aria-controls="board-customize"
      className={ACTION}
    >
      {body}
    </button>
  );
}

/** What is waiting for you, and arranging Home. Adding is in the side menu (the dock on phones). Without `onEdit`, Customize opens the detailed board ready to edit. */
export function HeroActions({
  review,
  editing = false,
  onEdit,
}: {
  review: number;
  editing?: boolean;
  onEdit?: () => void;
}) {
  const t = useTranslations("board");
  const customize = {
    label: t("customize"),
    icon: <SlidersHorizontal className="size-5" strokeWidth={2.2} aria-hidden />,
  };
  return (
    <div className="mt-7 flex justify-center gap-3 sm:gap-6">
      <Action
        label={t("heroReview")}
        href="/transactions?review=1"
        badge={review}
        icon={<Check className="size-5" strokeWidth={2.2} aria-hidden />}
      />
      {onEdit ? (
        <Action {...customize} onClick={onEdit} expanded={editing} />
      ) : (
        <Action {...customize} href="/?view=full&customize=1" />
      )}
    </div>
  );
}
