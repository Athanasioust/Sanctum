import type { Translate, TranslationKey } from "./index";

/**
 * Words Sanctum stores in English and shows translated: a campaign's data keeps
 * `"Evocation"` or `"dungeon"` whatever the language, so switching language
 * never rewrites anything and an exported campaign reads the same everywhere.
 */
export type TermGroup =
  | "ability"
  | "skill"
  | "damage"
  | "school"
  | "size"
  | "alignment"
  | "language"
  | "rarity"
  | "item"
  | "place"
  | "storyEvent"
  | "stance"
  | "calendarEvent"
  | "noteColor"
  | "status"
  | "relation";

/**
 * How a stored word reads in the chosen language. Anything the dictionaries
 * don't know (a homebrew damage type, a school you made up) comes back exactly
 * as it was written.
 */
export function term(t: Translate, group: TermGroup, value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  const key = `term.${group}.${slug}`;
  const text = t(key as TranslationKey);
  return text === key ? value : text;
}
