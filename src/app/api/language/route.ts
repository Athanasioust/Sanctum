import { z } from "zod";
import { apiRoute, json, parseBody, readJson } from "@/lib/api";
import { rememberLocale } from "@/lib/i18n/server";
import { LOCALES } from "@/lib/i18n/locales";

const languageSchema = z.object({ locale: z.enum(LOCALES.map((l) => l.code)) });

/** Store the DM's language, for the player view on devices without their cookie. */
export const PUT = apiRoute(async (req) => {
  const { locale } = parseBody(languageSchema, await readJson(req));
  rememberLocale(locale);
  return json({ locale });
});
