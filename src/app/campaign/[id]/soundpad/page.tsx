import { asc, eq } from "drizzle-orm";
import { Music } from "lucide-react";
import { db } from "@/db";
import { soundAssets, soundscapes } from "@/db/schema";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { Soundpad } from "@/components/soundpad/soundpad";
import { SoundpadPopOut } from "@/components/soundpad/soundpad-pop-out";
import { getTranslation } from "@/lib/i18n/server";
import { byName } from "@/lib/text/sort-server";

export const dynamic = "force-dynamic";

export default async function SoundpadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { t } = await getTranslation();
  const campaignId = Number((await params).id);

  const [assets, scapes] = await Promise.all([
    byName(db
      .select()
      .from(soundAssets)
      .where(eq(soundAssets.campaignId, campaignId))
      .orderBy(asc(soundAssets.name))),
    byName(db
      .select()
      .from(soundscapes)
      .where(eq(soundscapes.campaignId, campaignId))
      .orderBy(asc(soundscapes.name))),
  ]);

  return (
    <PageContainer>
      <PageHeader
        title={t("nav.soundpad")}
        description={t("sound.pageHint")}
        icon={Music}
        actions={<SoundpadPopOut campaignId={campaignId} />}
      />
      <Soundpad campaignId={campaignId} assets={assets} soundscapes={scapes} />
    </PageContainer>
  );
}
