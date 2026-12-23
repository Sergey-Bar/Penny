import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Old Home URL: one Home now lives at "/", preserving the chosen view and optional tab. */
export default async function TodayPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const tab = (await searchParams).tab;
  redirect(tab ? `/?view=today&tab=${encodeURIComponent(tab)}` : "/?view=today");
}
