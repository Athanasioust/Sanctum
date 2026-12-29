/** Alphabetical order in the chosen language, not the computer's. */

const collators = new Map<string, Intl.Collator>();

export function compareText(locale: string): (a: string, b: string) => number {
  let collator = collators.get(locale);
  if (!collator) {
    collator = new Intl.Collator(locale);
    collators.set(locale, collator);
  }
  return collator.compare;
}
