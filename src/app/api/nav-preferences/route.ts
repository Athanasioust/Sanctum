import { apiRoute, json, parseBody, readJson } from "@/lib/api";
import { setSetting } from "@/lib/app-settings";
import { NAV_PREFERENCES_KEY, navPreferencesSchema } from "@/lib/nav-preferences";

/** Save the sidebar preferences. The campaign layout reads them as it renders. */
export const PUT = apiRoute(async (req) => {
  const preferences = parseBody(navPreferencesSchema, await readJson(req));
  setSetting(NAV_PREFERENCES_KEY, JSON.stringify(preferences));
  return json(preferences);
});
