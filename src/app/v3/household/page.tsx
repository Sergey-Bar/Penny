import { getTranslations } from "next-intl/server";
import { getHouseholdSummary } from "@penny/db";
import { pageWorkspaceId } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export default async function V3HouseholdPage() {
  const t = await getTranslations("v3");
  const h = await getTranslations("v3hubs");
  const db = v3Database();
  if (!db)
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t("household")}</h1>
        <p className="text-sm text-muted-foreground">{t("setupTitle")}</p>
      </div>
    );
  const household = await getHouseholdSummary(db, await pageWorkspaceId());
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("household")}</h1>
        <p className="text-sm text-muted-foreground">
          {h("members")}: {household.members}
        </p>
      </div>
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-semibold">{h("profiles")}</h2>
        {household.profiles.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{h("noProfiles")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {household.profiles.map((profile) => (
              <li key={profile.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="grid size-8 place-items-center rounded-full bg-muted">
                  {profile.emoji ?? profile.name.slice(0, 1)}
                </span>
                <span className="font-medium">{profile.name}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
