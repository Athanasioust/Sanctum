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
