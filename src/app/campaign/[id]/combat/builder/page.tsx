import Link from "next/link";
import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { ArrowLeft, Swords } from "lucide-react";
import { db } from "@/db";
import { characters, combatParticipants, encounters, npcs } from "@/db/schema";
import { SavedEncounters } from "@/components/combat/encounter-controls";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import {
  EncounterBuilder,
  type BuilderChar,
  type BuilderMonster,
  type OpenedPlan,
} from "@/components/combat/encounter-builder";
import { abilityModifier } from "@/lib/dnd";
import { CR_XP } from "@/lib/constants";
import { getTranslation } from "@/lib/i18n/server";
import { byName } from "@/lib/text/sort-server";

export const dynamic = "force-dynamic";

export default async function EncounterBuilderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ plan?: string }>;
}) {
  const { t } = await getTranslation();
  const campaignId = Number((await params).id);
  const planId = Number((await searchParams).plan);

  const [chars, monsters, savedRows, activeRows] = await Promise.all([
    byName(db.select().from(characters).where(eq(characters.campaignId, campaignId)).orderBy(asc(characters.name))),
    byName(db.select().from(npcs).where(eq(npcs.campaignId, campaignId)).orderBy(asc(npcs.name))),
    db
      .select()
      .from(encounters)
      .where(and(eq(encounters.campaignId, campaignId), eq(encounters.isTemplate, true)))
      .orderBy(desc(encounters.createdAt)),
    db
      .select({ id: encounters.id })
      .from(encounters)
      .where(
        and(
          eq(encounters.campaignId, campaignId),
          eq(encounters.status, "active"),
          eq(encounters.isTemplate, false),
        ),
      )
      .limit(1),
  ]);
  const savedCounts = savedRows.length
    ? await db
        .select({ encounterId: combatParticipants.encounterId, n: count() })
        .from(combatParticipants)
        .where(inArray(combatParticipants.encounterId, savedRows.map((e) => e.id)))
        .groupBy(combatParticipants.encounterId)
    : [];
  const saved = savedRows.map((e) => ({
    ...e,
    combatants: savedCounts.find((c) => c.encounterId === e.id)?.n ?? 0,
  }));

  // A saved encounter reopened from the list below, if it was planned here.
  const planned = Number.isInteger(planId) ? savedRows.find((e) => e.id === planId) : undefined;
  const opened: OpenedPlan | null =
    planned?.plan ? { id: planned.id, name: planned.name, plan: planned.plan } : null;

  const party: BuilderChar[] = chars.map((c) => ({
    id: c.id,
    name: c.name,
    level: c.level,
    hpMax: c.hpMax,
    armorClass: c.armorClass,
  }));

  const pool: BuilderMonster[] = monsters
    .filter((n) => n.type === "monster" || n.isTemplate)
    .map((n) => ({
      id: n.id,
      name: n.name,
      cr: n.challengeRating,
      xp: n.experiencePoints || CR_XP[n.challengeRating] || 0,
      hpMax: n.hpMax,
      armorClass: n.armorClass,
      initiativeMod: abilityModifier(n.dex),
      isTemplate: n.isTemplate,
    }));

  return (
    <PageContainer>
      <Link
        href={`/campaign/${campaignId}/combat`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {t("page.builder.back")}
      </Link>
      <PageHeader
        title={t("nav.encounterBuilder")}
        description={t("page.builder.hint")}
        icon={Swords}
      />
      <EncounterBuilder
        key={opened?.id ?? "new"}
        campaignId={campaignId}
        party={party}
        monsters={pool}
        opened={opened}
      />
      <SavedEncounters campaignId={campaignId} saved={saved} fightInProgress={activeRows.length > 0} />
    </PageContainer>
  );
}
