import type { Row } from "./types";

export const EMERGENCY_TIPS: Row[] = [
  [
    "emergency-fund",
    "emergency",
    ["noEmergency"],
    "/calculators/emergency",
    "קרן חירום לפני הכול",
    "שאפו לכמה חודשי הוצאות בצד, בכסף נזיל ובסיכון נמוך, לפני השקעות לטווח ארוך.",
    "An emergency fund comes first",
    "Aim for a few months of expenses set aside, liquid and low-risk, before long-term investing.",
  ],
  [
    "emergency-separate",
    "emergency",
    ["noEmergency"],
    null,
    'הפרידו את קרן החירום מהעו"ש',
    'כסף שיושב בעו"ש נוטה להתבזבז. חשבון או פיקדון נפרד שומר עליו.',
    "Keep the emergency fund apart",
    "Money in checking tends to get spent. A separate account or deposit protects it.",
  ],
  [
    "emergency-start-small",
    "emergency",
    ["noEmergency", "overdraft"],
    null,
    "מתחילים מסכום קטן",
    "אפילו כרית קטנה של חודש אחד מונעת כניסה למינוס בגלל תיקון רכב או מכשיר שהתקלקל.",
    "Start with a small cushion",
    "Even one month's cushion keeps a car repair or broken appliance from pushing you into overdraft.",
  ],
  [
    "emergency-idle",
    "emergency",
    ["idle"],
    "/investments",
    'כסף מיותר בעו"ש לא מרוויח',
    'מעבר לכרית הביטחון, כסף בעו"ש לרוב לא נושא ריבית. שקלו פיקדון, קרן כספית או השקעה.',
    "Extra cash in checking earns little",
    "Beyond your buffer, checking usually pays no interest. Consider a deposit, money-market fund or investing.",
  ],
];
