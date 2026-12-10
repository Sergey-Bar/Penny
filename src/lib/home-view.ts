/**
 * The one Home has three saved views. `?view=` wins on an old link, otherwise the remembered choice
 * opens. "detailed" is the pre-v2 cookie name for the same full board.
 */
export const HOME_VIEW_COOKIE = "home_view";
export type HomeView = "today" | "focus" | "full";

export function homeViewFrom(cookie: string | null | undefined): HomeView {
  if (cookie === "today") return "today";
  if (cookie === "full" || cookie === "detailed") return "full";
  return "focus";
}

/** Called from the Home switch. A year, like the other interface preferences. */
export function rememberHomeView(view: HomeView) {
  document.cookie = `${HOME_VIEW_COOKIE}=${view === "full" ? "full" : view}; path=/; max-age=31536000; samesite=lax`;
}
