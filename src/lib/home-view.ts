/** Home always opens on "focus"; `?view=today` and `?view=full` are the two pages behind it ("detailed" is an old link to the board). */
export type HomeView = "today" | "focus" | "full";

export function homeViewFrom(view: string | null | undefined): HomeView {
  if (view === "today") return "today";
  if (view === "full" || view === "detailed") return "full";
  return "focus";
}
