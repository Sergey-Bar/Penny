"use client";

import type { ReactNode } from "react";
import { ProviderBadge } from "@/components/setup/provider-badge";
import { BetaBadge } from "@/components/settings/section-shell";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** One column on phones, two from tablets up, so names fit without clipping. */
export function InstitutionGrid({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("-mx-3 grid grid-cols-1 gap-x-2 gap-y-0.5 sm:grid-cols-2", className)}>
      {children}
    </div>
  );
}

/** One institution to choose: its mark and name. The whole row is the button. */
export function InstitutionTile({
  label,
  color,
  domain,
  beta,
  trailing,
  selected,
  onClick,
  labelFor,
  className,
}: {
  label: string;
  color: string;
  domain?: string;
  beta?: boolean;
  /** What a click does or the state it is in, at the end of the row. */
  trailing?: ReactNode;
  selected?: boolean;
  onClick?: () => void;
  /** Accessible name when the tile does more than pick the institution. */
  labelFor?: string;
  className?: string;
}) {
  const tBank = useTranslations("settings.bank");
  const head = (
    <>
      <ProviderBadge color={color} name={label} domain={domain} size={40} radius={20} />
      <span title={label} className="min-w-0 flex-1 line-clamp-2 font-medium leading-tight">
        {label}
      </span>
      {beta && <BetaBadge label={tBank("beta")} />}
      {trailing}
    </>
  );
  return (
    <div
      className={cn(
        "flex flex-col rounded-2xl transition-colors",
        selected ? "bg-selection" : onClick && "hover:bg-hover",
        className,
      )}
    >
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          aria-pressed={selected}
          aria-label={labelFor}
          className="flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2 text-start focus-visible:outline-2 focus-visible:outline-ring"
        >
          {head}
        </button>
      ) : (
        <div className="flex min-h-14 items-center gap-3 px-3 py-2">{head}</div>
      )}
    </div>
  );
}
