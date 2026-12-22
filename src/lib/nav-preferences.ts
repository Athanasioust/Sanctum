import { z } from "zod";

/** Sidebar preferences, app-wide: collapsed groups, and icons only or full width. */
export const navPreferencesSchema = z.object({
  /** Groups the DM has collapsed. Anything absent is expanded. */
  collapsedGroups: z.array(z.string().max(40)).max(40),
  /** Desktop rail narrowed to icons only. */
  railCollapsed: z.boolean(),
});
export type NavPreferences = z.infer<typeof navPreferencesSchema>;

export const NAV_PREFERENCES_KEY = "navPreferences";
export const NAV_DEFAULTS: NavPreferences = { collapsedGroups: [], railCollapsed: false };

/** A stored value, or null if there is none or it can't be read. */
export function parseNavPreferences(raw: string | null): NavPreferences | null {
  if (!raw) return null;
  try {
    return navPreferencesSchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}
