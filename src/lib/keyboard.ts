import { keyBelongsToFocus } from "@/lib/combat-shortcuts";

/** Anything that takes over the page: dialogs, sheets, menus, the palette, the tour. */
const OVERLAYS =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-tour-overlay]';

/**
 * Whether an app-wide shortcut should ignore this key press: it was typed into
 * something, came with a modifier, belongs to an open dialog, or the page has
 * already used it.
 *
 * Pages listen on `document` and app-wide shortcuts on `window`, which hears a
 * key press after `document` does. So a page's own keys always win.
 */
export function globalKeyBlocked(event: KeyboardEvent): boolean {
  return (
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    keyBelongsToFocus(event) ||
    document.querySelector(OVERLAYS) !== null
  );
}

/**
 * The key a shortcut should be matched against. Letters come out lower case
 * for the whole Latin alphabet; on a layout that types another script (Greek,
 * Cyrillic, Hebrew…) the letter printed at that position on a Latin keyboard
 * stands in, so `d` works without switching layouts. Other keys pass through.
 *
 * Punctuation is left alone unless `anyKey` is set, because on some Latin
 * layouts it sits where another has a letter (a French "," is on M's place),
 * while Greek has ";" on Q's.
 */
export function shortcutKey(event: KeyboardEvent, { anyKey = false } = {}): string {
  const { key } = event;
  if (/^[a-z]$/i.test(key)) return key.toLowerCase();
  const letter = /^Key([A-Z])$/.exec(event.code)?.[1];
  const otherScript = key.length === 1 && /\p{L}/u.test(key) && !/\p{Script=Latin}/u.test(key);
  if (letter && (otherScript || (anyKey && key.length === 1))) return letter.toLowerCase();
  return key;
}
