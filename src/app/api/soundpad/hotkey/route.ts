import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { soundAssets, soundscapes } from "@/db/schema";
import { ApiError, apiRoute, json, parseBody, readJson } from "@/lib/api";
import { soundHotkeySchema } from "@/lib/validators";

const bodySchema = z.object({
  campaignId: z.number().int().positive(),
  type: z.enum(["sound", "soundscape"]),
  id: z.number().int().positive(),
  key: soundHotkeySchema.nullable(),
});

/**
 * Give a number key to a sound or soundscape, or take its key away (`null`).
 * A key has one owner, so it moves; `movedFrom` names who had it.
 */
export const PUT = apiRoute(async (req) => {
  const { campaignId, type, id, key } = parseBody(bodySchema, await readJson(req));
  const target = type === "sound" ? soundAssets : soundscapes;
  const movedFrom = db.transaction((tx) => {
    const owned = and(eq(target.id, id), eq(target.campaignId, campaignId));
    if (!tx.select({ id: target.id }).from(target).where(owned).get()) throw new ApiError("err.notFound", 404);
    let previous: string | null = null;
    if (key) {
      for (const table of [soundAssets, soundscapes]) {
        const holders = tx
          .update(table)
          .set({ hotkey: null })
          .where(and(eq(table.campaignId, campaignId), eq(table.hotkey, key)))
          .returning({ id: table.id, name: table.name })
          .all();
        for (const h of holders) if (table !== target || h.id !== id) previous = h.name;
      }
    }
    tx.update(target).set({ hotkey: key }).where(owned).run();
    return previous;
  });
  return json({ movedFrom });
});
