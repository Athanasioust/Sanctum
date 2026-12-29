import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { db } from "@/db";
import { characterResources, characters } from "@/db/schema";
import { PageContainer } from "@/components/shared/page-header";
import { CharacterDetail } from "@/components/characters/character-detail";
import { getTranslation } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function CharacterDetailPage({
  params,
}: {
  params: Promise<{ id: string; characterId: string }>;
}) {
  const { t } = await getTranslation();
  const { id, characterId } = await params;
  const campaignId = Number(id);
  const [character] = await db
    .select()
    .from(characters)
    .where(eq(characters.id, Number(characterId)));
  if (!character || character.campaignId !== campaignId) notFound();

  const resources = await db
    .select()
    .from(characterResources)
    .where(eq(characterResources.characterId, character.id))
    .orderBy(asc(characterResources.id));

  return (
    <PageContainer>
      <Link
        href={`/campaign/${campaignId}/characters`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {t("page.char.back")}
      </Link>
      <CharacterDetail character={character} campaignId={campaignId} resources={resources} />
    </PageContainer>
  );
}
