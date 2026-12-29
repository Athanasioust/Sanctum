import "server-only";
import { getLocale } from "@/lib/i18n/server";
import { compareText } from "./sort";

/**
 * Rows in alphabetical order for the chosen language. SQLite compares bytes,
 * which puts "Ά" before "Α", "É" after "Z" and "b" after "C", so a query
 * ordered by name goes through here.
 */
export async function byName<T extends { name: string } | { title: string }>(rows: PromiseLike<T[]>): Promise<T[]> {
  const [list, locale] = await Promise.all([rows, getLocale()]);
  const compare = compareText(locale);
  const label = (row: T) => ("name" in row ? row.name : row.title);
  // A stable sort: rows with the same name keep the order the query gave them.
  return [...list].sort((a, b) => compare(label(a), label(b)));
}
