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
  Trash2,
  BriefcaseBusiness,
  FileUp,
  LifeBuoy,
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
 * One Home and five content areas (Money, Plan, Wealth, Household, Insights); Settings stays outside, behind the
 * profile. `items` are the area's tabs: the pages used most, six at most. `extra` are its quieter pages: listed under
 * the same area in search and in /more, and shown as one more tab only while you are on them. Every page has one home.
 * Labels live in messages under navGroups.
 */
export const NAVIGATION_GROUPS = [
  {
    key: "home",
    Icon: LayoutDashboard,
    // One Home: the view switch lives inside it; /today and /focus are redirects.
    items: [item("/", "home", LayoutDashboard)],
    extra: [],
  },
  {
    // Every day: what came in, what went out, what is about to.
    key: "money",
    Icon: CreditCard,
    items: [
      item("/transactions", "transactions", CreditCard),
      item("/accounts", "accounts", Wallet),
      item("/budget", "budget", Calculator),
      item("/recurring", "recurring", Repeat),
      item("/calendar", "calendar", CalendarDays),
      item("/trackers", "trackers", Target),
    ],
    extra: [
      item("/reconciliation", "reconciliation", ListChecks),
      item("/control", "moneyCenter", LayoutDashboard),
      item("/control/tower", "controlTower", Table2),
      item("/optimizations", "optimizations", Wand2),
      item("/trash", "trash", Trash2),
    ],
  },
  {
    // What comes next: purchases, goals, independence, tax.
    key: "plan",
    Icon: Flag,
    items: [
      item("/planned", "planned", CalendarClock),
      item("/journey", "journey", Flag),
      item("/fi", "fi", Flame),
      item("/tax", "tax", BadgePercent),
      item("/business", "business", BriefcaseBusiness),
    ],
    extra: [
      item("/payslip", "payslip", ScrollText),
      item("/life", "life", Milestone),
      item("/calculators", "calculators", SquareFunction),
      item("/journal", "journal", NotebookPen),
    ],
  },
  {
    // What you own and what you owe.
    key: "wealth",
    Icon: Layers,
    items: [
      item("/investments", "investments", TrendingUp),
      item("/net-worth", "netWorth", LineChart),
      item("/pension", "pension", PiggyBank),
      item("/loans", "loans", HandCoins),
      item("/housing", "housing", Building2),
      item("/ventures", "ventures", Rocket),
    ],
    extra: [item("/debt", "debt", CreditCard), item("/accounts/portfolios", "portfolios", Layers)],
  },
  {
    // The people, the papers and what protects them.
    key: "household",
    Icon: Users,
    items: [
      item("/household", "household", Users),
      item("/groups", "groups", Group),
      item("/insurance", "insurance", ShieldCheck),
      item("/car", "car", Car),
      item("/inbox", "inbox", Inbox),
      item("/benefits", "benefits", Gift),
    ],
    extra: [
      item("/access", "userAccess", LockKeyhole),
      item("/vault", "vault", LockKeyhole),
      item("/rights", "rights", Scale),
      item("/status", "status", IdCard),
      item("/beneficiaries", "beneficiaries", HeartHandshake),
      item("/connections", "connections", FileUp),
    ],
  },
  {
    // Looking back and understanding.
    key: "insights",
    Icon: ChartColumn,
    items: [
      item("/overview", "overview", PieChart),
      item("/reports", "reports", ChartColumn),
      item("/recap", "recap", ScrollText),
      item("/reviews", "reviews", ListChecks),
      item("/ask", "ask", MessageCircleQuestion),
    ],
    extra: [item("/pivot", "pivot", Table2), item("/wellbeing", "wellbeing", HeartPulse)],
  },
];

export const ALL_TOOLS_PAGE = item("/more", "more", Grid2X2);

/** Pages outside the areas that must still be reachable from search and /more. */
const EXTRA_NAV_PAGES = [
  item("/settings/connections?tab=import", "import", FileUp),
  item("/learn", "learn", GraduationCap),
  item("/help", "help", LifeBuoy),
  item("/trust", "trust", ShieldCheck),
  item("/settings", "settings", Settings),
  ALL_TOOLS_PAGE,
];

/** Pages that open as a tab of another page's address, by the address they have in the menu. */
const TAB_PAGES: Record<string, string> = {
  "/?tab=control": "/control",
  "/planned?tab=calendar": "/calendar",
  "/reports?tab=pivot": "/pivot",
  "/overview?tab=recap": "/recap",
};

/** The menu's address for what is on screen. */
export const navPath = (path: string, tab: string | null) =>
  TAB_PAGES[`${path}?tab=${tab}`] ?? path;

/** The area a page belongs to and its own row there. The longest address wins: /accounts/portfolios is not /accounts. */
export function areaOf(path: string) {
  return NAVIGATION_GROUPS.flatMap((group) =>
    [...group.items, ...group.extra].map((page) => ({ group, page })),
  )
    .filter(({ page }) => page.match(path))
    .sort((a, b) => b.page.href.length - a.page.href.length)[0];
}

/** One generated index for /more, the command palette and the route-list test. */
export const ALL_NAV_PAGES = [
  ...NAVIGATION_GROUPS.flatMap((group) =>
    [...group.items, ...group.extra].map((entry) => ({ ...entry, group: group.key })),
  ),
  ...EXTRA_NAV_PAGES.map((entry) => ({ ...entry, group: "more" })),
];
