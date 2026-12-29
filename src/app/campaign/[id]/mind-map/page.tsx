import { asc, desc, eq } from "drizzle-orm";
import { Network } from "lucide-react";
import { db } from "@/db";
import { characters, factions, locations, mindMaps, npcs, quests } from "@/db/schema";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { MindMap, type LinkableEntity } from "@/components/mindmap/mind-map";
import { getTranslation } from "@/lib/i18n/server";
import { byName } from "@/lib/text/sort-server";

export const dynamic = "force-dynamic";

export default async function MindMapPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { t } = await getTranslation();
  const campaignId = Number((await params).id);
  const mapParam = Number((await searchParams).map);

  const [maps, npcRows, locationRows, questRows, factionRows, characterRows] =
    await Promise.all([
      db
        .select()
        .from(mindMaps)
        .where(eq(mindMaps.campaignId, campaignId))
        .orderBy(desc(mindMaps.updatedAt)),
      byName(db
        .select({ id: npcs.id, name: npcs.name })
        .from(npcs)
        .where(eq(npcs.campaignId, campaignId))
        .orderBy(asc(npcs.name))),
      byName(db
        .select({ id: locations.id, name: locations.name })
        .from(locations)
        .where(eq(locations.campaignId, campaignId))
        .orderBy(asc(locations.name))),
      byName(db
        .select({ id: quests.id, name: quests.title })
        .from(quests)
        .where(eq(quests.campaignId, campaignId))
        .orderBy(asc(quests.title))),
      byName(db
        .select({ id: factions.id, name: factions.name })
        .from(factions)
        .where(eq(factions.campaignId, campaignId))
        .orderBy(asc(factions.name))),
      byName(db
        .select({ id: characters.id, name: characters.name })
        .from(characters)
        .where(eq(characters.campaignId, campaignId))
        .orderBy(asc(characters.name))),
    ]);

  // Everything a node can point at, flattened into one pick list.
  const entities: LinkableEntity[] = [
    ...npcRows.map((r) => ({ ...r, type: "npc" as const })),
    ...locationRows.map((r) => ({ ...r, type: "location" as const })),
    ...questRows.map((r) => ({ ...r, type: "quest" as const })),
    ...factionRows.map((r) => ({ ...r, type: "faction" as const })),
    ...characterRows.map((r) => ({ ...r, type: "character" as const })),
  ];

  return (
    <PageContainer>
      <PageHeader
        title={t("nav.mindMap")}
        description={t("mind.pageHint")}
        icon={Network}
      />
      <MindMap
        campaignId={campaignId}
        initialActiveId={Number.isInteger(mapParam) && mapParam > 0 ? mapParam : null}
        maps={maps}
        entities={entities}
      />
    </PageContainer>
  );
}
