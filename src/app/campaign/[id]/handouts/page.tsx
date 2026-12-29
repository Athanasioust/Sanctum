import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { handouts } from "@/db/schema";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { HandoutsManager } from "@/components/handouts/handouts-manager";
import { Image } from "lucide-react";
import { getTranslation } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function HandoutsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { t } = await getTranslation();
  const id = Number((await params).id);

  const allHandouts = await db
    .select()
    .from(handouts)
    .where(eq(handouts.campaignId, id))
    .orderBy(asc(handouts.sortOrder));

  return (
    <PageContainer>
      <PageHeader
        icon={Image}
        title={t("nav.handouts")}
        description={t("handout.pageHint")}
      />
      <HandoutsManager campaignId={id} initialHandouts={allHandouts} />
    </PageContainer>
  );
}
