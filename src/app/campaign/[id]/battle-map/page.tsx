import { and, desc, eq } from "drizzle-orm";
import { Grid3x3, Monitor } from "lucide-react";
import { db } from "@/db";
import { battleMaps, encounters } from "@/db/schema";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { BattleMap } from "@/components/combat/battle-map";
import { getTranslation } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function BattleMapPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { t } = await getTranslation();
  const campaignId = Number((await params).id);
  const mapParam = Number((await searchParams).map);

  const [maps, allEncounters] = await Promise.all([
    db
      .select()
      .from(battleMaps)
      .where(eq(battleMaps.campaignId, campaignId))
      .orderBy(desc(battleMaps.updatedAt)),
    db
      .select()
      .from(encounters)
      .where(and(eq(encounters.campaignId, campaignId), eq(encounters.isTemplate, false)))
      .orderBy(desc(encounters.createdAt)),
  ]);

  return (
    <PageContainer>
      <PageHeader
        title={t("nav.battleMap")}
        description={t("battleMap.pageHint")}
        icon={Grid3x3}
        actions={
          <Button variant="outline" asChild>
            <a href={`/screen/${campaignId}`} target="_blank" rel="noopener noreferrer">
              <Monitor className="size-4" /> {t("player.title")}
            </a>
          </Button>
        }
      />
      <BattleMap
        campaignId={campaignId}
        initialActiveId={Number.isInteger(mapParam) && mapParam > 0 ? mapParam : null}
        maps={maps}
        encounters={allEncounters}
      />
    </PageContainer>
  );
}
