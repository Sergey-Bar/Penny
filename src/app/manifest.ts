import type { MetadataRoute } from "next";
import { cookies, headers } from "next/headers";
import { defaultLocale, isLocale, type Locale } from "@/i18n/routing";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function requestLocale(cookieValue: string | undefined, acceptLanguage: string | null): Locale {
  if (isLocale(cookieValue)) return cookieValue;
  const languages = (acceptLanguage ?? "").split(",").map((part) => part.trim().toLowerCase());
  for (const language of languages) {
    if (language.startsWith("he") || language.startsWith("iw")) return "he";
    if (language.startsWith("ru")) return "ru";
    if (language.startsWith("fr")) return "fr";
    if (language.startsWith("en")) return "en";
  }
  return defaultLocale;
}

const SHORTCUTS: Record<Locale, { today: string; money: string; plan: string; planning: string }> =
  {
    he: { today: "היום", money: "כסף", plan: "תכנון", planning: "מתכנן" },
    en: { today: "Today", money: "Money", plan: "Plan", planning: "Planning" },
    ru: { today: "Сегодня", money: "Деньги", plan: "План", planning: "Планирование" },
    fr: { today: "Aujourd’hui", money: "Argent", plan: "Plan", planning: "Planification" },
  };

/**
 * The installable PWA is the v3 client for iOS, Android and the desktop browser. The native
 * wrappers are intentionally not required: the app uses a standalone display, safe-area insets and
 * an offline shell, and the service worker never caches financial API responses.
 *
 * This metadata route is evaluated at request time (cookies/headers force dynamic rendering), so a
 * v3 deployment always starts at /v3 with the right lang/dir even when the image was built once.
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const jar = await cookies();
  const requestHeaders = await headers();
  const locale = requestLocale(
    jar.get("NEXT_LOCALE")?.value,
    requestHeaders.get("accept-language"),
  );
  const dir = locale === "he" ? "rtl" : "ltr";
  const v3 = process.env.PENNY_V3 === "1";
  const startUrl = v3 ? "/v3" : "/";
  const labels = SHORTCUTS[locale] ?? SHORTCUTS.en;
  const shortcuts: MetadataRoute.Manifest["shortcuts"] = v3
    ? [
        {
          name: labels.today,
          short_name: labels.today,
          url: "/v3",
          icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
        },
        {
          name: labels.money,
          short_name: labels.money,
          url: "/v3/money",
          icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
        },
        {
          name: labels.plan,
          short_name: labels.plan,
          url: "/v3/plan",
          icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
        },
        {
          name: labels.planning,
          short_name: labels.planning,
          url: "/v3/planning",
          icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
        },
      ]
    : [
        {
          name: "Today",
          short_name: "Today",
          url: "/",
          icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
        },
        {
          name: "Transactions",
          short_name: "Money",
          url: "/transactions",
          icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
        },
        {
          name: "Budget",
          short_name: "Plan",
          url: "/budget",
          icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
        },
        {
          name: "Control Tower",
          short_name: "Control",
          url: "/control/tower",
          icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
        },
      ];
  return {
    // A stable identity keeps an installed app attached when start_url moves between "/" and "/v3".
    id: "/",
    name: "Penny",
    short_name: "Penny",
    description:
      "Local-first household finance, with a clear plan and an assistant that shows its work.",
    lang: locale,
    dir,
    start_url: startUrl,
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "any",
    background_color: "#f6f5f8",
    theme_color: "#15141a",
    categories: ["finance", "productivity", "utilities"],
    prefer_related_applications: false,
    ...(v3
      ? {}
      : {
          share_target: {
            action: "/share",
            method: "GET" as const,
            params: { title: "title", text: "text", url: "url" },
          },
        }),
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts,
    screenshots: [
      {
        src: "/screenshots/home-light.png",
        sizes: "3200x2200",
        type: "image/png",
        form_factor: "wide",
        label: "Penny home",
      },
      {
        src: "/screenshots/transactions-light.png",
        sizes: "3200x2200",
        type: "image/png",
        form_factor: "wide",
        label: "Transactions",
      },
      {
        src: "/screenshots/home-light.png",
        sizes: "1080x1920",
        type: "image/png",
        form_factor: "narrow",
        label: "Penny home",
      },
      {
        src: "/screenshots/dashboard-light.png",
        sizes: "1080x1920",
        type: "image/png",
        form_factor: "narrow",
        label: "Dashboard",
      },
    ],
  };
}
