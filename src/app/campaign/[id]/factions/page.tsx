import { and, asc, eq } from "drizzle-orm";
import { Flag } from "lucide-react";
import { db } from "@/db";
import { factions, npcs } from "@/db/schema";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { FactionsBoard } from "@/components/factions/factions-board";
import { getTranslation } from "@/lib/i18n/server";
import { byName } from "@/lib/text/sort-server";

export const dynamic = "force-dynamic";

export default async function FactionsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { t } = await getTranslation();
  const campaignId = Number((await params).id);
  const [list, npcOptions] = await Promise.all([
    byName(db.select().from(factions).where(eq(factions.campaignId, campaignId)).orderBy(asc(factions.name))),
    byName(db
      .select({ id: npcs.id, name: npcs.name })
      .from(npcs)
      .where(and(eq(npcs.campaignId, campaignId), eq(npcs.isTemplate, false)))
      .orderBy(asc(npcs.name))),
  ]);

  return (
    <PageContainer>
      <PageHeader
        title={t("nav.factions")}
        description={t("faction.pageHint")}
        icon={Flag}
      />
      <FactionsBoard campaignId={campaignId} initialFactions={list} npcs={npcOptions} />
    </PageContainer>
  );
}
