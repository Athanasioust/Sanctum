import "server-only";
import { cookies } from "next/headers";
import { createTranslator, type Translate } from "./index";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "./locales";
import { getSetting, setSetting } from "@/lib/app-settings";

const LOCALE_SETTING = "locale";

/** The language the DM last chose, whichever device is asking. */
function storedLocale(): Locale {
  try {
    const value = getSetting(LOCALE_SETTING);
    return isLocale(value) ? value : DEFAULT_LOCALE;
  } catch {
    // An unreadable database has its own error page, which still needs a language.
    return DEFAULT_LOCALE;
  }
}

/** Keep the DM's choice where a player's phone, which has no cookie, can use it too. */
export function rememberLocale(locale: Locale): void {
  if (storedLocale() !== locale) setSetting(LOCALE_SETTING, locale);
}

/**
 * The language chosen in Settings: the cookie on the DM's own browser, and the
 * stored choice everywhere else, so the player view speaks the DM's language.
 */
export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  const value = store.get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : storedLocale();
}

/** Locale plus a translator, for server components rendering UI chrome. */
export async function getTranslation(): Promise<{ locale: Locale; t: Translate }> {
  const locale = await getLocale();
  return { locale, t: createTranslator(locale) };
}
