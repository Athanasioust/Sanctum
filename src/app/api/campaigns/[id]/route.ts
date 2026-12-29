import { eq } from "drizzle-orm";
import { db } from "@/db";
import { deleteOwnedByCampaign } from "@/db/owned";
import { campaigns } from "@/db/schema";
import { ApiError, apiRoute, json, readJson, parseBody, requireId } from "@/lib/api";
import { campaignUpdateSchema } from "@/lib/validators";

type Params = { id: string };

export const GET = apiRoute<Params>(async (_req, { params }) => {
  const id = requireId((await params).id);
  const row = await db.query.campaigns.findFirst({ where: eq(campaigns.id, id) });
  if (!row) throw new ApiError("err.campaignNotFound", 404);
  return json(row);
});

export const PATCH = apiRoute<Params>(async (req, { params }) => {
  const id = requireId((await params).id);
  const body = parseBody(campaignUpdateSchema, await readJson(req));
  const [row] = await db
    .update(campaigns)
    .set(body)
    .where(eq(campaigns.id, id))
    .returning();
  if (!row) throw new ApiError("err.campaignNotFound", 404);
  return json(row);
});

export const DELETE = apiRoute<Params>(async (_req, { params }) => {
  const id = requireId((await params).id);
  // Characters and NPCs go with the campaign by foreign key; what they own has
  // none, so it is deleted first, in the same transaction.
  const row = db.transaction((tx) => {
    deleteOwnedByCampaign(tx, id);
    return tx.delete(campaigns).where(eq(campaigns.id, id)).returning().get();
  });
  if (!row) throw new ApiError("err.campaignNotFound", 404);
  return json({ success: true });
});
