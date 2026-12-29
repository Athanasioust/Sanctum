import { UserPlus } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { CharacterWizard } from "@/components/characters/character-wizard";
import { getTranslation } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function NewCharacterPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { t } = await getTranslation();
  const campaignId = Number((await params).id);
  return (
    <PageContainer>
      <PageHeader
        title={t("page.char.new")}
        description={t("page.char.newHint")}
        icon={UserPlus}
      />
      <CharacterWizard campaignId={campaignId} />
    </PageContainer>
  );
}
