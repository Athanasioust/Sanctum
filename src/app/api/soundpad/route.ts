import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { campaigns, soundAssets, soundpadMixers, soundscapes } from "@/db/schema";
import { ApiError, apiRoute, json, parseBody, readJson } from "@/lib/api";
import { getSetting, setSetting } from "@/lib/app-settings";
import { DEFAULT_FADE_SECONDS, MAX_FADE_SECONDS } from "@/lib/soundpad/settings";
import { mixerStateSchema } from "@/lib/validators";
import { byName } from "@/lib/text/sort-server";

/** Crossfade length in seconds: the DM's taste, so one setting for the app. */
const FADE_KEY = "soundpadFadeSeconds";

function fadeSeconds(): number {
  const stored = getSetting(FADE_KEY);
  const value = stored === null ? NaN : Number(stored);
  return value >= 0 && value <= MAX_FADE_SECONDS ? value : DEFAULT_FADE_SECONDS;
}

/** Everything the soundpad needs to start: library, mixer as it was left, crossfade. */
export const GET = apiRoute(async (req) => {
  const campaignId = Number(new URL(req.url).searchParams.get("campaignId"));
  if (!Number.isInteger(campaignId) || campaignId <= 0) throw new ApiError("campaignId is required", 400);
  const [assets, scapes, mixers] = await Promise.all([
    byName(db.select().from(soundAssets).where(eq(soundAssets.campaignId, campaignId)).orderBy(asc(soundAssets.name))),
    byName(db.select().from(soundscapes).where(eq(soundscapes.campaignId, campaignId)).orderBy(asc(soundscapes.name))),
    db.select().from(soundpadMixers).where(eq(soundpadMixers.campaignId, campaignId)),
  ]);
  return json({ assets, soundscapes: scapes, mixer: mixers[0]?.state ?? null, fadeSeconds: fadeSeconds() });
});

const patchSchema = z.object({
  campaignId: z.number().int().positive(),
  mixer: mixerStateSchema.optional(),
  fadeSeconds: z.number().min(0).max(MAX_FADE_SECONDS).optional(),
});

export const PATCH = apiRoute(async (req) => {
  const { campaignId, mixer, fadeSeconds: fade } = parseBody(patchSchema, await readJson(req));
  if (mixer) {
    const campaign = await db.query.campaigns.findFirst({ where: eq(campaigns.id, campaignId) });
    if (!campaign) throw new ApiError("err.notFound", 404);
    db.insert(soundpadMixers)
      .values({ campaignId, state: mixer })
      .onConflictDoUpdate({ target: soundpadMixers.campaignId, set: { state: mixer, updatedAt: new Date() } })
      .run();
  }
  if (fade !== undefined) setSetting(FADE_KEY, String(fade));
  return json({ ok: true });
});
