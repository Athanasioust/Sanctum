import { z } from "zod";
import { apiRoute, json, parseBody, readJson } from "@/lib/api";
import { getSetting, setSetting } from "@/lib/app-settings";

/**
 * App-wide combat tracker preferences. Kept in the app_settings table rather
 * than localStorage because the desktop app's origin changes every launch.
 */
const AUTO_REMOVE_KEY = "combatAutoRemoveExpiredConditions";

const patchSchema = z.object({
  autoRemoveExpiredConditions: z.boolean(),
});

function current() {
  return { autoRemoveExpiredConditions: getSetting(AUTO_REMOVE_KEY) === "1" };
}

export const GET = apiRoute(async () => json(current()));

export const PATCH = apiRoute(async (req) => {
  const body = parseBody(patchSchema, await readJson(req));
  setSetting(AUTO_REMOVE_KEY, body.autoRemoveExpiredConditions ? "1" : "0");
  return json(current());
});
