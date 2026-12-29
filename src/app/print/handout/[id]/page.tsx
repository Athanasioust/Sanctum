import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { handouts } from "@/db/schema";
import { HandoutPrint } from "@/components/print/handout-print";
import { renderMarkdown } from "@/lib/markdown";
import { getTranslation } from "@/lib/i18n/server";
import { stripSecrets } from "@/lib/secrets";

export const dynamic = "force-dynamic";

type Params = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ capture?: string; copy?: string }>;
};

async function loadHandout(raw: string) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return null;
  const [row] = await db
    .select({ id: handouts.id, title: handouts.title, content: handouts.content, imageUrl: handouts.imageUrl })
    .from(handouts)
    .where(eq(handouts.id, id));
  return row ?? null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { t } = await getTranslation();
  const handout = await loadHandout((await params).id);
  // The desktop export names the saved file after the page title.
  return { title: handout?.title ?? t("atlas.link.handout") };
}

/**
 * A handout on its own, styled for sharing: what the desktop app renders to a
 * PDF or PNG, and what a browser user prints. DM-only like every page outside
 * /screen; the local-network guard never serves it to another device.
 *
 * Made for handing to players, so `:::secret` passages are removed on the
 * server unless the DM asked for their own copy (`?copy=dm`), which keeps
 * them in the "DM only" box.
 */
export default async function PrintHandoutPage({ params, searchParams }: Params) {
  const [{ id }, { capture, copy }, { t }] = await Promise.all([params, searchParams, getTranslation()]);
  const handout = await loadHandout(id);
  const dmCopy = copy === "dm";
  return (
    <HandoutPrint
      handout={
        handout
          ? {
              title: handout.title,
              imageUrl: handout.imageUrl,
              html: renderMarkdown(dmCopy ? handout.content : stripSecrets(handout.content), {
                secretLabel: t("secret.label"),
              }),
            }
          : null
      }
      capture={capture === "1"}
      dmCopy={dmCopy}
    />
  );
}
