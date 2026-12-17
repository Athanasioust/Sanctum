import { z } from "zod";
import { apiRoute, json, parseBody, readJson } from "@/lib/api";
import { getSetting, setSetting } from "@/lib/app-settings";

/**
 * Dice roller preferences, app-wide. Kept in the app_settings table rather
 * than localStorage because the desktop app's origin changes every launch.
 */
const ANIMATED_KEY = "diceAnimated";

const patchSchema = z.object({
  animated: z.boolean(),
});

function current() {
  // Animated dice are on until the DM turns them off.
  return { animated: getSetting(ANIMATED_KEY) !== "0" };
}

export const GET = apiRoute(async () => json(current()));

export const PATCH = apiRoute(async (req) => {
  const body = parseBody(patchSchema, await readJson(req));
  setSetting(ANIMATED_KEY, body.animated ? "1" : "0");
  return json(current());
});
