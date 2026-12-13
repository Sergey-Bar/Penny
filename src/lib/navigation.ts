import {
  LayoutDashboard,
  Wallet,
  PieChart,
  Layers,
  Flag,
  CalendarDays,
  Inbox,
  ShieldCheck,
  LockKeyhole,
  PiggyBank,
  Users,
  Calculator,
  GraduationCap,
  Building2,
  HeartPulse,
  Flame,
  Car,
  MessageCircleQuestion,
  ScrollText,
  NotebookPen,
  ListChecks,
  HeartHandshake,
  IdCard,
  Scale,
  Target,
  HandCoins,
  Rocket,
  Group,
  Repeat,
  Wrench,
  TrendingUp,
  CreditCard,
  CalendarClock,
  ChartColumn,
  Milestone,
  SquareFunction,
  Table2,
  LineChart,
  Wand2,
  BadgePercent,
  Gift,
  Grid2X2,
  Settings,
} from "lucide-react";

const item = (href: string, key: string, Icon: typeof Wallet) => ({
  href,
  key,
  Icon,
  match: (path: string) =>
    href === "/" ? path === "/" : path === href || path.startsWith(href + "/"),
});

/**
 * Seven hubs and one home. Home has a saved view switch (Today, Focus, Full); Settings stays
 * outside the seven and lives behind the gear. Labels live in messages under navGroups.
 * Every other page is reachable through its hub, search, or the generated /more index.
 */
export const NAVIGATION_GROUPS = [
  {
    key: "home",
    Icon: LayoutDashboard,
    // One Home: the view switch lives inside it; /today and /focus are redirects.
    items: [item("/", "home", LayoutDashboard)],
  },
  {
    key: "transactions",
    Icon: CreditCard,
    items: [
      item("/transactions", "transactions", CreditCard),
      item("/reviews", "reviews", ListChecks),
      item("/groups", "groups", Group),
      item("/optimizations", "optimizations", Wrench),
      item("/recurring", "recurring", Repeat),
    ],
  },
  {
    key: "budget",
    Icon: Calculator,
    items: [
      item("/budget", "budget", Calculator),
      item("/planned", "planned", CalendarDays),
      item("/trackers", "trackers", Target),
      item("/calendar", "calendar", CalendarDays),
    ],
  },
  {
    key: "plan",
    Icon: Flag,
    items: [
      item("/journey", "journey", Flag),
      item("/life", "life", Milestone),
      item("/fi", "fi", Flame),
      item("/tax", "tax", BadgePercent),
      item("/inbox", "inbox", Inbox),
    ],
  },
  {
    key: "wealth",
    Icon: Layers,
    items: [
      item("/accounts", "accounts", Wallet),
      item("/investments", "investments", TrendingUp),
      item("/pension", "pension", PiggyBank),
      item("/loans", "loans", HandCoins),
      item("/ventures", "ventures", Rocket),
      item("/car", "car", Car),
      item("/insurance", "insurance", ShieldCheck),
      item("/business", "business", Building2),
    ],
  },
  {
    key: "insights",
    Icon: ChartColumn,
    items: [
      item("/overview", "overview", PieChart),
      item("/reports", "reports", ChartColumn),
      item("/pivot", "pivot", Table2),
      item("/net-worth", "netWorth", LineChart),
      item("/recap", "recap", ScrollText),
      item("/wellbeing", "wellbeing", HeartPulse),
      item("/ask", "ask", MessageCircleQuestion),
      item("/markets", "markets", CalendarClock),
    ],
  },
  {
    key: "benefits",
    Icon: BadgePercent,
    items: [item("/benefits", "benefits", Gift)],
  },
];

/** Pages that are not hub rows but must still be reachable from search and /more. */
const EXTRA_NAV_PAGES = [
  item("/calculators", "calculators", SquareFunction),
  item("/learn", "learn", GraduationCap),
  item("/trash", "trash", Wrench),
  item("/reconciliation", "reconciliation", ListChecks),
  item("/journal", "journal", NotebookPen),
  item("/beneficiaries", "beneficiaries", HeartHandshake),
  item("/status", "status", IdCard),
  item("/rights", "rights", Scale),
  item("/accounts/portfolios", "portfolios", Layers),
  item("/debt", "debt", HandCoins),
  item("/housing", "housing", Building2),
  item("/payslip", "payslip", ScrollText),
  item("/settings/connections?tab=import", "import", Wand2),
  item("/control/tower", "controlTower", Table2),
  item("/more", "more", Grid2X2),
  item("/vault", "vault", LockKeyhole),
  item("/household", "household", Users),
  item("/settings", "settings", Settings),
  item("/help", "help", MessageCircleQuestion),
  item("/trust", "trust", ShieldCheck),
];

/** One generated index for /more, the command palette and the route-list test. */
export const ALL_NAV_PAGES = [
  ...NAVIGATION_GROUPS.flatMap((group) =>
    group.items.map((entry) => ({ ...entry, group: group.key })),
  ),
  ...EXTRA_NAV_PAGES.map((entry) => ({ ...entry, group: "more" })),
];
