import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { Users, Plus } from "lucide-react";
import { db } from "@/db";
import { characters } from "@/db/schema";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { CharacterGrid } from "@/components/characters/character-grid";
import { Button } from "@/components/ui/button";
import { getTranslation } from "@/lib/i18n/server";
import { byName } from "@/lib/text/sort-server";

export const dynamic = "force-dynamic";

export default async function CharactersPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { t } = await getTranslation();
  const campaignId = Number((await params).id);
  const list = await byName(db
    .select()
    .from(characters)
    .where(eq(characters.campaignId, campaignId))
    .orderBy(asc(characters.name)));

  return (
    <PageContainer>
      <PageHeader
        title={t("nav.characters")}
        description={t("page.char.hint")}
        icon={Users}
        actions={
          list.length > 0 ? (
            <Button asChild>
              <Link href={`/campaign/${campaignId}/characters/new`}>
                <Plus className="size-4" />
                {t("page.char.new")}
              </Link>
            </Button>
          ) : null
        }
      />

      {list.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t("page.char.none")}
          description={t("page.char.noneHint")}
          action={
            <Button asChild>
              <Link href={`/campaign/${campaignId}/characters/new`}>
                <Plus className="size-4" />
                {t("page.char.new")}
              </Link>
            </Button>
          }
        />
      ) : (
        <CharacterGrid campaignId={campaignId} characters={list} />
      )}
    </PageContainer>
  );
}
