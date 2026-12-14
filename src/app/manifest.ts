import type { MetadataRoute } from "next";

/**
 * The installable PWA is the v3 client for iOS, Android and the desktop browser. The native
 * wrappers are intentionally not required: the app uses a standalone display, safe-area insets and
 * an offline shell, and the service worker never caches financial API responses.
 */
export default function manifest(): MetadataRoute.Manifest {
  const startUrl = process.env.PENNY_V3 === "1" ? "/v3" : "/";
  return {
    id: startUrl,
    name: "Penny",
    short_name: "Penny",
    description:
      "Local-first household finance, with a clear plan and an assistant that shows its work.",
    lang: "he",
    dir: "rtl",
    start_url: startUrl,
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "any",
    background_color: "#f7f7f4",
    theme_color: "#1f7a5c",
    categories: ["finance", "productivity", "utilities"],
    prefer_related_applications: false,
    share_target: {
      action: "/share",
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    },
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
    shortcuts: [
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
    ],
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
    ],
  };
}
