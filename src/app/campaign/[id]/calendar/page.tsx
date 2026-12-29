import { desc, eq } from "drizzle-orm";
import { Calendar as CalendarIcon } from "lucide-react";
import { db } from "@/db";
import { campaigns, calendarEvents } from "@/db/schema";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { CalendarClient } from "@/components/calendar/calendar-client";
import { getTranslation } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function CalendarPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { t } = await getTranslation();
  const campaignId = Number((await params).id);
  const [[campaign], events] = await Promise.all([
    db.select().from(campaigns).where(eq(campaigns.id, campaignId)),
    db.select().from(calendarEvents).where(eq(calendarEvents.campaignId, campaignId)).orderBy(desc(calendarEvents.createdAt)),
  ]);

  return (
    <PageContainer>
      <PageHeader
        title={t("nav.calendar")}
        description={t("calendar.pageHint")}
        icon={CalendarIcon}
      />
      <CalendarClient
        campaignId={campaignId}
        calendarType={campaign?.inWorldCalendarType ?? "real"}
        customConfig={campaign?.customCalendarConfig ?? null}
        initialEvents={events}
        initialInWorldDate={campaign?.currentInWorldDate ?? null}
      />
    </PageContainer>
  );
}
