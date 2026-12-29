import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq, or } from "drizzle-orm";
import { ArrowLeft, Pencil } from "lucide-react";
import { db } from "@/db";
import { npcs, npcRelationships } from "@/db/schema";
import { AppearsOnMaps } from "@/components/atlas/appears-on-maps";
import { PageContainer } from "@/components/shared/page-header";
import { StatBlock } from "@/components/npcs/stat-block";
import { EntityActions } from "@/components/shared/entity-actions";
import {
  SaveToBestiaryButton,
  AddToEncounterButton,
} from "@/components/npcs/npc-clone-actions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { NpcRelationshipsSection } from "@/components/npcs/npc-relationships-section";
import { PortraitUpload } from "@/components/shared/portrait-upload";
import { getTranslation } from "@/lib/i18n/server";
import { byName } from "@/lib/text/sort-server";

export const dynamic = "force-dynamic";

export default async function NpcDetailPage({
  params,
}: {
  params: Promise<{ id: string; npcId: string }>;
}) {
  const { t } = await getTranslation();
  const { id, npcId } = await params;
  const campaignId = Number(id);
  const npcIdNum = Number(npcId);
  const [npc] = await db.select().from(npcs).where(eq(npcs.id, npcIdNum));
  if (!npc || npc.campaignId !== campaignId) notFound();

  const [allNpcs, relationships] = await Promise.all([
    byName(db.select({ id: npcs.id, name: npcs.name }).from(npcs).where(eq(npcs.campaignId, campaignId)).orderBy(asc(npcs.name))),
    db.select().from(npcRelationships).where(
      or(eq(npcRelationships.sourceNpcId, npcIdNum), eq(npcRelationships.targetNpcId, npcIdNum)),
    ),
  ]);

  return (
    <PageContainer>
      <Link
        href={`/campaign/${campaignId}/npcs`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {t("page.npc.back")}
      </Link>

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-4">
          <PortraitUpload name={npc.name} url={npc.portraitUrl} endpoint={`/api/npcs/${npc.id}`} />
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-3xl font-semibold tracking-tight">{npc.name}</h1>
            <Badge variant={npc.type === "monster" ? "destructive" : "secondary"}>
              {npc.type === "monster" ? t("npc.kindMonster") : t("atlas.link.npc")}
            </Badge>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AddToEncounterButton npc={npc} campaignId={campaignId} />
          <SaveToBestiaryButton npc={npc} />
          <Button asChild variant="outline">
            <Link href={`/campaign/${campaignId}/npcs/${npc.id}/edit`}>
              <Pencil className="size-4" /> {t("action.edit")}
            </Link>
          </Button>
          <EntityActions
            deleteEndpoint={`/api/npcs/${npc.id}`}
            kind="npc"
            redirectTo={`/campaign/${campaignId}/npcs`}
          />
        </div>
      </div>

      <AppearsOnMaps campaignId={campaignId} linkType="npc" linkId={npc.id} />
      <StatBlock npc={npc} />

      <NpcRelationshipsSection
        npcId={npcIdNum}
        campaignId={campaignId}
        npcs={allNpcs}
        initialRelationships={relationships}
      />
    </PageContainer>
  );
}
