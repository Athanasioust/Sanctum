import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { BookOpen, Network, Plus, Skull } from "lucide-react";
import { db } from "@/db";
import { npcRelationships, npcs } from "@/db/schema";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { InfoCallout } from "@/components/shared/info-callout";
import { TabLinks } from "@/components/shared/tab-links";
import { NpcGrid } from "@/components/npcs/npc-grid";
import { GenerateButton } from "@/components/generators/generate-button";
import { SeedBestiaryButton } from "@/components/npcs/seed-bestiary-button";
import { RelationsGraph } from "@/components/relations/relations-graph";
import { Button } from "@/components/ui/button";
import { getTranslation } from "@/lib/i18n/server";
import { Rich } from "@/components/i18n/rich";
import { byName } from "@/lib/text/sort-server";

export const dynamic = "force-dynamic";

/**
 * The campaign's cast, in three views.
 *
 * Bestiary and Relations used to be their own sidebar entries; they're tabs
 * here now, selected by `?tab=`. Their old routes redirect to these tabs, so
 * bookmarks and deep links keep working.
 */
const TABS = ["cast", "bestiary", "relations"] as const;
type NpcTab = (typeof TABS)[number];

function normalizeTab(value: string | string[] | undefined): NpcTab {
  const first = Array.isArray(value) ? value[0] : value;
  return TABS.includes(first as NpcTab) ? (first as NpcTab) : "cast";
}

export default async function NpcsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { t } = await getTranslation();
  const campaignId = Number((await params).id);
  const tab = normalizeTab((await searchParams).tab);
  const base = `/campaign/${campaignId}/npcs`;

  return (
    <PageContainer>
      <TabLinks
        className="mb-5"
        active={tab}
        tabs={[
          { value: "cast", label: t("tab.cast"), href: base, icon: Skull },
          { value: "bestiary", label: t("nav.bestiary"), href: `${base}?tab=bestiary`, icon: BookOpen },
          { value: "relations", label: t("nav.relations"), href: `${base}?tab=relations`, icon: Network },
        ]}
      />

      {tab === "cast" ? <CastTab campaignId={campaignId} /> : null}
      {tab === "bestiary" ? <BestiaryTab campaignId={campaignId} /> : null}
      {tab === "relations" ? <RelationsTab campaignId={campaignId} /> : null}
    </PageContainer>
  );
}

/** The living NPCs and monsters actually in play. */
async function CastTab({ campaignId }: { campaignId: number }) {
  const { t } = await getTranslation();
  const list = await byName(db
    .select()
    .from(npcs)
    .where(and(eq(npcs.campaignId, campaignId), eq(npcs.isTemplate, false)))
    .orderBy(asc(npcs.name)));

  return (
    <>
      <PageHeader
        title={t("nav.npcs")}
        description={t("page.npc.hint")}
        icon={Skull}
        actions={
          list.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <GenerateButton campaignId={campaignId} generatorId="npc" />
              <Button asChild>
                <Link href={`/campaign/${campaignId}/npcs/new`}>
                  <Plus className="size-4" /> {t("page.npc.new")}
                </Link>
              </Button>
            </div>
          ) : null
        }
      />
      {list.length > 0 ? (
        <InfoCallout>
          <Rich
            text={t("page.npc.callout")}
            parts={{ bestiary: <strong className="text-foreground">{t("tab.bestiary")}</strong> }}
          />
        </InfoCallout>
      ) : null}

      {list.length === 0 ? (
        <EmptyState
          icon={Skull}
          title={t("page.npc.none")}
          description={t("page.npc.noneHint")}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <GenerateButton campaignId={campaignId} generatorId="npc" variant="default" />
              <Button variant="outline" asChild>
                <Link href={`/campaign/${campaignId}/npcs/new`}>
                  <Plus className="size-4" /> {t("page.npc.new")}
                </Link>
              </Button>
            </div>
          }
        />
      ) : (
        <NpcGrid campaignId={campaignId} npcs={list} />
      )}
    </>
  );
}

/** The reusable stat-block library. */
async function BestiaryTab({ campaignId }: { campaignId: number }) {
  const { t } = await getTranslation();
  const list = await byName(db
    .select()
    .from(npcs)
    .where(and(eq(npcs.campaignId, campaignId), eq(npcs.isTemplate, true)))
    .orderBy(asc(npcs.name)));

  return (
    <>
      <PageHeader
        title={t("nav.bestiary")}
        description={t("page.bestiary.hint")}
        icon={BookOpen}
        actions={
          list.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <SeedBestiaryButton campaignId={campaignId} />
              <Button asChild>
                <Link href={`/campaign/${campaignId}/bestiary/new`}>
                  <Plus className="size-4" /> {t("page.bestiary.new")}
                </Link>
              </Button>
            </div>
          ) : null
        }
      />
      {list.length > 0 ? (
        <InfoCallout>
          <Rich
            text={t("page.bestiary.callout")}
            parts={{
              addToCampaign: <strong className="text-foreground">{t("npc.addToCampaign")}</strong>,
              cast: <strong className="text-foreground">{t("tab.cast")}</strong>,
              toEncounter: <strong className="text-foreground">{t("npc.toEncounter")}</strong>,
            }}
          />
        </InfoCallout>
      ) : null}

      {list.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={t("page.bestiary.none")}
          description={t("page.bestiary.noneHint")}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <SeedBestiaryButton campaignId={campaignId} variant="default" />
              <Button variant="outline" asChild>
                <Link href={`/campaign/${campaignId}/bestiary/new`}>
                  <Plus className="size-4" /> {t("page.bestiary.new")}
                </Link>
              </Button>
            </div>
          }
        />
      ) : (
        <NpcGrid campaignId={campaignId} npcs={list} basePath="bestiary" kind="template" />
      )}
    </>
  );
}

/** The web of relationships between NPCs. */
async function RelationsTab({ campaignId }: { campaignId: number }) {
  const { t } = await getTranslation();
  const [allRelationships, allNpcs] = await Promise.all([
    db
      .select()
      .from(npcRelationships)
      .where(eq(npcRelationships.campaignId, campaignId)),
    byName(db
      .select({ id: npcs.id, name: npcs.name })
      .from(npcs)
      .where(eq(npcs.campaignId, campaignId))
      .orderBy(asc(npcs.name))),
  ]);

  return (
    <>
      <PageHeader
        icon={Network}
        title={t("page.rel.title")}
        description={t("page.rel.hint")}
      />
      <RelationsGraph
        campaignId={campaignId}
        initialRelationships={allRelationships}
        npcs={allNpcs}
      />
    </>
  );
}
