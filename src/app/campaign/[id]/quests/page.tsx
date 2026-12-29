import { eq } from "drizzle-orm";
import { db } from "@/db";
import { quests } from "@/db/schema";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { GenerateButton } from "@/components/generators/generate-button";
import { QuestsBoard } from "@/components/quests/quests-board";
import { ListTodo } from "lucide-react";
import { getTranslation } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function QuestsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { t } = await getTranslation();
  const id = Number((await params).id);

  const allQuests = await db
    .select()
    .from(quests)
    .where(eq(quests.campaignId, id));

  return (
    <PageContainer>
      <PageHeader
        icon={ListTodo}
        title={t("nav.quests")}
        description={t("quest.pageHint")}
        actions={<GenerateButton campaignId={id} generatorId="quest" size="sm" />}
      />
      <QuestsBoard campaignId={id} initialQuests={allQuests} />
    </PageContainer>
  );
}
