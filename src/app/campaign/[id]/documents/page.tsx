import { asc, eq } from "drizzle-orm";
import { FileText } from "lucide-react";
import { db } from "@/db";
import { documents } from "@/db/schema";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { DocumentsLibrary } from "@/components/documents/documents-library";
import { getTranslation } from "@/lib/i18n/server";
import { byName } from "@/lib/text/sort-server";

export const dynamic = "force-dynamic";

export default async function DocumentsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { t } = await getTranslation();
  const campaignId = Number((await params).id);
  const list = await byName(db
    .select()
    .from(documents)
    .where(eq(documents.campaignId, campaignId))
    .orderBy(asc(documents.name)));

  return (
    <PageContainer>
      <PageHeader
        title={t("nav.documents")}
        description={t("docs.pageHint")}
        icon={FileText}
      />
      <DocumentsLibrary campaignId={campaignId} documents={list} />
    </PageContainer>
  );
}
