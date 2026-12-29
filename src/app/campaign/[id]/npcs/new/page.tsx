import { Skull } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { NpcForm } from "@/components/npcs/npc-form";
import { getTranslation } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function NewNpcPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { t } = await getTranslation();
  const campaignId = Number((await params).id);
  return (
    <PageContainer>
      <PageHeader title={t("page.npc.new")} description={t("page.npc.newHint")} icon={Skull} />
      <NpcForm campaignId={campaignId} redirectBase="npcs" />
    </PageContainer>
  );
}
