import { useTranslations } from "next-intl";
import { translateProviderName } from "@/lib/i18n-data";
import type { TransactionCard } from "@/lib/types";

export function CardBadge({ card }: { card: TransactionCard }) {
  const banks = useTranslations("banks");
  const name = card.nickname || translateProviderName(card.provider, card.provider, banks);
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1 self-start rounded-md bg-muted px-1.5 py-0.5 text-footnote text-muted-foreground">
      {card.last4 && (
        <bdi dir="ltr" className="shrink-0 tabular-nums">
          {card.last4}
        </bdi>
      )}
      <bdi className="truncate" title={name}>
        {name}
      </bdi>
    </span>
  );
}
