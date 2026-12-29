import { de, el, enUS, es, fr, it, pt } from "date-fns/locale";
import type { Locale as DateLocale } from "date-fns";
import type { Locale } from "./locales";

const DATE_LOCALES: Record<Locale, DateLocale> = { en: enUS, de, fr, es, it, pt, el };

/**
 * Month names, day order and "3 days ago" in the chosen language, for date-fns:
 * `format(date, "PPP", { locale: dateLocale(locale) })`. date-fns writes
 * English unless told otherwise, whatever the system language is.
 */
export function dateLocale(locale: Locale): DateLocale {
  return DATE_LOCALES[locale] ?? enUS;
}
