import { BANKING_TIPS } from "./banking";
import { BUDGET_TIPS } from "./budget";
import { DEBT_TIPS } from "./debt";
import { EMERGENCY_TIPS } from "./emergency";
import { INCOME_TIPS } from "./income";
import { INSURANCE_TIPS } from "./insurance";
import { INVESTING_TIPS } from "./investing";
import { KIDS_TIPS } from "./kids";
import { MORTGAGE_TIPS } from "./mortgage";
import { PENSION_TIPS } from "./pension";
import { RETIREMENT_TIPS } from "./retirement";
import { SAVINGS_TIPS } from "./savings";
import { SEASONAL_TIPS } from "./seasonal";
import { SHOPPING_TIPS } from "./shopping";
import { TAX_TIPS } from "./tax";
import type { Row } from "./types";

export const TIP_ROWS: Row[] = [
  ...BUDGET_TIPS,
  ...EMERGENCY_TIPS,
  ...DEBT_TIPS,
  ...PENSION_TIPS,
  ...SAVINGS_TIPS,
  ...TAX_TIPS,
  ...INSURANCE_TIPS,
  ...BANKING_TIPS,
  ...MORTGAGE_TIPS,
  ...INVESTING_TIPS,
  ...KIDS_TIPS,
  ...SHOPPING_TIPS,
  ...SEASONAL_TIPS,
  ...INCOME_TIPS,
  ...RETIREMENT_TIPS,
];
