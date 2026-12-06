import { formatMoney, type MoneyFormatOptions } from "@/lib/money";

export interface MoneyProps extends MoneyFormatOptions {
  value: number;
  className?: string;
}

/**
 * The one money cell. Screens pass privacy/sign/compact instead of building strings around
 * `shekels`, so a hidden amount cannot leak through one component that forgot the setting.
 */
export function Money({ value, className, ...options }: MoneyProps) {
  return (
    <span className={className} data-money>
      {formatMoney(value, options)}
    </span>
  );
}
