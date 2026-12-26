import { getTranslations } from "next-intl/server";
import Link from "next/link";
import {
  evaluateWorkspaceRights,
  protectionForWorkspace,
  recommendationsForWorkspace,
  topActions,
  listMembersWithFacts,
} from "@/server/v3/finance360/service";
import { computePlaybooksForWorkspace } from "@/server/v3/finance360/review";
import { pageWorkspaceId } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";

async function financeContext() {
  const db = v3Database();
  if (!db) return null;
  try {
    return { db, workspaceId: await pageWorkspaceId() };
  } catch {
    return null;
  }
}

export async function RightsPanel({ memberId }: { memberId?: number }) {
  const t = await getTranslations("finance360");
  const ctx = await financeContext();
  if (!ctx) return null;
  const members = await evaluateWorkspaceRights(ctx.db, ctx.workspaceId, {
    memberId,
    persist: false,
  }).catch(() => []);
  const hasItems = members.some((member) =>
    member.items.some((item) => item.status !== "not_applicable"),
  );
  return (
    <section className="mb-4 space-y-2 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{t("rights")}</h2>
        <Link className="text-sm underline" href="/connections">
          {t("connections")}
        </Link>
      </div>
      <p className="text-xs text-muted-foreground">{t("rightsNote")}</p>
      {!hasItems ? (
        <p className="text-sm text-muted-foreground">{t("rightsEmpty")}</p>
      ) : (
        <div className="space-y-3">
          {members.map((member) => {
            const items = member.items
              .filter((item) => item.status !== "not_applicable")
              .slice(0, 6);
            if (items.length === 0) return null;
            return (
              <div key={member.memberId}>
                <h3 className="text-sm font-medium">{member.memberName}</h3>
                <ul className="mt-1 space-y-1 text-sm">
                  {items.map((item) => (
                    <li key={item.catalogId} className="flex flex-wrap gap-2 text-muted-foreground">
                      <span className="text-foreground">{item.catalogId}</span>
                      <span>{item.status}</span>
                      {item.missingFacts.length > 0 ? (
                        <span>
                          {t("missingFacts")}: {item.missingFacts.join(", ")}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export async function ProtectionPanel({ memberId }: { memberId?: number }) {
  const t = await getTranslations("finance360");
  const ctx = await financeContext();
  if (!ctx) return null;
  const { report } = await protectionForWorkspace(ctx.db, ctx.workspaceId, { memberId }).catch(
    () => ({
      report: { members: {}, overlaps: [], informational: [], missingFacts: [] },
    }),
  );
  const rows = Object.entries(report.members).flatMap(([id, list]) =>
    list.filter((item) => item.status !== "no_gap").map((item) => ({ id, item })),
  );
  return (
    <section className="mb-4 space-y-2 rounded-2xl border border-border bg-card p-4">
      <h2 className="font-semibold">{t("protection")}</h2>
      <p className="text-xs text-muted-foreground">{t("protectionNote")}</p>
      {rows.length === 0 && report.overlaps.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("protectionEmpty")}</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {rows.slice(0, 10).map(({ id, item }) => (
            <li key={`${id}:${item.type}`} className="text-muted-foreground">
              <span className="text-foreground">{item.type}</span> · {item.status}
            </li>
          ))}
          {report.overlaps.map((overlap) => (
            <li key={`${overlap.memberId}:${overlap.kind}`} className="text-muted-foreground">
              <span className="text-foreground">{overlap.kind}</span> · {overlap.title.en}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export async function PlaybooksPanel() {
  const t = await getTranslations("finance360");
  const ctx = await financeContext();
  if (!ctx) return null;
  const rows = await computePlaybooksForWorkspace(ctx.db, ctx.workspaceId).catch(() => []);
  return (
    <section className="mb-4 space-y-2 rounded-2xl border border-border bg-card p-4">
      <h2 className="font-semibold">{t("life")}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("noPlaybooks")}</p>
      ) : (
        <div className="space-y-2">
          {rows.map((row) => (
            <div key={row.memberId}>
              <h3 className="text-sm font-medium">{row.memberName}</h3>
              <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
                {row.playbooks.slice(0, 6).map((playbook) => (
                  <li key={playbook.id}>
                    <span className="text-foreground">{playbook.title.en}</span>
                    {playbook.gentle ? " · gentle" : ""} — {playbook.summary.en}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export async function HouseholdPanel() {
  const t = await getTranslations("finance360");
  const ctx = await financeContext();
  if (!ctx) return null;
  const rows = await listMembersWithFacts(ctx.db, ctx.workspaceId).catch(() => []);
  return (
    <section className="mb-4 space-y-2 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{t("household")}</h2>
        <nav className="flex gap-3 text-sm">
          <Link className="underline" href="/rights">
            {t("rights")}
          </Link>
          <Link className="underline" href="/insurance">
            {t("protection")}
          </Link>
          <Link className="underline" href="/connections">
            {t("connections")}
          </Link>
          <Link className="underline" href="/pension/compare">
            {t("pensionCompare")}
          </Link>
        </nav>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("rightsEmpty")}</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {rows.map((row) => (
            <li key={row.member.id} className="flex flex-wrap gap-2 text-muted-foreground">
              <span className="text-foreground">{row.member.name}</span>
              <span>{row.member.relationship}</span>
              <span>{row.member.visibility}</span>
              {row.member.birthDate ? <span>{row.member.birthDate}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export async function TopActionsPanel() {
  const t = await getTranslations("finance360");
  const ctx = await financeContext();
  if (!ctx) return null;
  const all = await recommendationsForWorkspace(ctx.db, ctx.workspaceId).catch(() => []);
  const actions = topActions(all.filter((item) => item.status === "open"));
  if (actions.length === 0) return null;
  return (
    <section
      className="mx-auto w-full max-w-5xl px-4 pt-3 md:px-6 lg:px-8"
      aria-label={t("topActions")}
    >
      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{t("topActions")}</h2>
          <Link className="text-sm underline" href="/household">
            {t("household")}
          </Link>
        </div>
        <ol className="mt-2 space-y-1 text-sm">
          {actions.slice(0, 3).map((action) => (
            <li key={`${action.dedupeKey ?? action.title}`} className="text-muted-foreground">
              <span className="text-foreground">{action.title}</span> — {action.why} [
              {action.source}]
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
