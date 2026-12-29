/**
 * Sanctum's i18n layer.
 *
 * Deliberately not react-i18next: its hooks only run in client components, and
 * Sanctum renders its page chrome in React Server Components. This is a plain
 * dictionary lookup instead, usable from both — the server reads the locale
 * cookie and translates directly, and a small context hands the same dictionary
 * to client components.
 *
 * Dictionaries are static JSON imported at build time, so nothing is fetched at
 * runtime and the app stays fully offline.
 */

import en from "./dictionaries/en.json";
import de from "./dictionaries/de.json";
import fr from "./dictionaries/fr.json";
import es from "./dictionaries/es.json";
import it from "./dictionaries/it.json";
import pt from "./dictionaries/pt.json";
import el from "./dictionaries/el.json";
import { DEFAULT_LOCALE, type Locale } from "./locales";

export type Dictionary = Record<string, string>;

const DICTIONARIES: Record<Locale, Dictionary> = { en, de, fr, es, it, pt, el };

/** Every key that exists, so a typo in a `t()` call is a type error. */
export type TranslationKey = keyof typeof en;

export function getDictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale] ?? DICTIONARIES[DEFAULT_LOCALE];
}

/** A key that also has a `…One` partner, for texts that count something. */
export type PluralKey = {
  [K in TranslationKey]: `${K}One` extends TranslationKey ? K : never;
}[TranslationKey];

export type TranslationParams = Record<string, string | number>;

export type Translate = {
  /**
   * The text for a key, with `{placeholders}` filled in. Numbers are written
   * the way the chosen language writes them; pass a string to keep digits
   * exactly as they are.
   */
  (key: TranslationKey, params?: TranslationParams): string;
  /**
   * The text for a count: `<key>One` when the language uses its singular for
   * that number (French does for 0 too), `<key>` otherwise. `{count}` is
   * filled in by itself.
   */
  n: (key: PluralKey, count: number, params?: TranslationParams) => string;
  /** A number the way the chosen language writes it. */
  num: (value: number) => string;
  /** "a, b and c" in the chosen language. */
  list: (items: string[]) => string;
  locale: Locale;
};

function fill(text: string, params: TranslationParams | undefined, num: (n: number) => string) {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params[name];
    return value === undefined ? whole : typeof value === "number" ? num(value) : value;
  });
}

/** One translator per language: every component asks for one, and the Intl objects aren't cheap. */
const translators = new Map<Locale, Translate>();

/**
 * Build a lookup for a language. A key it hasn't translated yet falls back to
 * English rather than showing the raw key, so a partial translation degrades
 * to a mixed-language UI instead of a broken one. `npm run i18n:check` keeps
 * that from ever shipping.
 */
export function createTranslator(locale: Locale): Translate {
  const ready = translators.get(locale);
  if (ready) return ready;
  const dictionary = getDictionary(locale);
  const numbers = new Intl.NumberFormat(locale);
  const plurals = new Intl.PluralRules(locale);
  const num = (value: number) => numbers.format(value);
  const lookup = (key: TranslationKey) => dictionary[key] ?? en[key] ?? key;
  const t = ((key, params) => fill(lookup(key), params, num)) as Translate;
  t.n = (key, count, params) =>
    fill(
      lookup((plurals.select(count) === "one" ? `${key}One` : key) as TranslationKey),
      { count, ...params },
      num,
    );
  t.num = num;
  t.list = (items) => new Intl.ListFormat(locale).format(items);
  t.locale = locale;
  translators.set(locale, t);
  return t;
}
