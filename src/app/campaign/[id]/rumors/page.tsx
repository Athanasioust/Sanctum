import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { rumors, npcs, locations } from "@/db/schema";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { GenerateButton } from "@/components/generators/generate-button";
import { RumorsBoard } from "@/components/rumors/rumors-board";
import { MessageCircleQuestion } from "lucide-react";
import { getTranslation } from "@/lib/i18n/server";
import { byName } from "@/lib/text/sort-server";

export const dynamic = "force-dynamic";

export default async function RumorsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { t } = await getTranslation();
  const id = Number((await params).id);

  const [allRumors, allNpcs, allLocations] = await Promise.all([
    db.select().from(rumors).where(eq(rumors.campaignId, id)).orderBy(desc(rumors.createdAt)),
    byName(db
      .select({ id: npcs.id, name: npcs.name })
      .from(npcs)
      .where(eq(npcs.campaignId, id))
      .orderBy(asc(npcs.name))),
    byName(db
      .select({ id: locations.id, name: locations.name })
      .from(locations)
      .where(eq(locations.campaignId, id))
      .orderBy(asc(locations.name))),
  ]);

  return (
    <PageContainer>
      <PageHeader
        icon={MessageCircleQuestion}
        title={t("nav.rumors")}
        description={t("rumor.pageHint")}
        actions={<GenerateButton campaignId={id} generatorId="rumor" size="sm" />}
      />
      <RumorsBoard
        campaignId={id}
        initialRumors={allRumors}
        npcs={allNpcs}
        locations={allLocations}
      />
    </PageContainer>
  );
}
