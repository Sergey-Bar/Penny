import { formatMoney, type MoneyFormatOptions } from "@/lib/money";
import { cn } from "@/lib/utils";

export interface MoneyProps extends MoneyFormatOptions {
  value: number;
  className?: string;
  /** Colour spending red and income green; off by default for neutral tables. */
  tone?: boolean;
}

/**
 * The one money cell. Screens pass privacy/sign/compact instead of building strings around
 * `shekels`, so a hidden amount cannot leak through one component that forgot the setting.
 */
export function Money({ value, className, tone = false, ...options }: MoneyProps) {
  return (
    <span
      className={cn(
        "tabular-nums",
        tone && (value < 0 ? "text-expense" : value > 0 ? "text-status-on-track" : ""),
        className,
      )}
      data-money
      data-privacy={options.privacy ? "hidden" : undefined}
    >
      {formatMoney(value, options)}
    </span>
  );
}
