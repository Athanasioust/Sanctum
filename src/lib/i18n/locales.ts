/**
 * Supported UI languages.
 *
 * The whole interface is translated, from buttons to error messages, and
 * `npm run i18n:check` fails when a text is missing somewhere. These stay
 * English on purpose, because that is the language the books and every table's
 * shorthand use: SRD rules text; spell, monster and condition names; class and
 * species names; generator results; the sample campaign; the changelog; and
 * shorthand such as HP, AC, DC, XP, CR, STR and d20.
 */
export const LOCALES = [
  { code: "en", label: "English", english: "English" },
  { code: "de", label: "Deutsch", english: "German" },
  { code: "fr", label: "Français", english: "French" },
  // Spanish, Italian and Portuguese started as machine-translated baselines
  // in 0.6 and are open to refinement by native speakers — fix a string in
  // src/lib/i18n/dictionaries/<code>.json. Missing keys fall back to English.
  { code: "es", label: "Español", english: "Spanish" },
  { code: "it", label: "Italiano", english: "Italian" },
  { code: "pt", label: "Português", english: "Portuguese" },
  { code: "el", label: "Ελληνικά", english: "Greek" },
] as const;

export type Locale = (typeof LOCALES)[number]["code"];

export const DEFAULT_LOCALE: Locale = "en";

/** Cookie the chosen language is stored in, readable by both server and client. */
export const LOCALE_COOKIE = "sanctum_locale";

export function isLocale(value: unknown): value is Locale {
  return LOCALES.some((l) => l.code === value);
}
