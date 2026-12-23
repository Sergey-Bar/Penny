"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { FileUp, Landmark, Plus, WalletCards } from "lucide-react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

/** What every + opens (side menu, phone dock): a transaction, or bring money in some other way. */
export function AddMenuItems({ onPick }: { onPick?: () => void }) {
  const router = useRouter();
  const t = useTranslations("topBar");
  const tShell = useTranslations("shell");
  const rows = [
    { href: "/transactions?add=1", label: tShell("addTransaction"), Icon: Plus },
    { href: "/settings/connections?tab=import", label: t("importFile"), Icon: FileUp },
    { href: "/settings/connections?tab=add", label: t("connectBank"), Icon: Landmark },
    { href: "/investments", label: t("addAccount"), Icon: WalletCards },
  ];
  return rows.map(({ href, label, Icon }) => (
    <DropdownMenuItem
      key={href}
      onClick={() => {
        onPick?.();
        router.push(href);
      }}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-selection">
        <Icon className="size-[18px]" aria-hidden />
      </span>
      {label}
    </DropdownMenuItem>
  ));
}
