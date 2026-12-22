import type { TranslationKey } from "@/lib/i18n";
import { COMBAT_SHORTCUTS } from "@/lib/combat-shortcuts";

/**
 * Every keyboard shortcut a DM page has, for the "?" overlay. Two parts of the
 * list live with what they belong to: the letters after `g` are `goKey` in
 * src/lib/nav.ts, and the number keys are set in each campaign's soundpad.
 */
export type Shortcut = { keys: string[]; actionKey: TranslationKey };

/** Work on every campaign page. Handled in keyboard-shortcuts.tsx. */
export const GLOBAL_SHORTCUTS: Shortcut[] = [
  { keys: ["?"], actionKey: "shortcuts.show" },
  { keys: ["Ctrl K", "⌘K"], actionKey: "shortcuts.search" },
  { keys: ["d"], actionKey: "shortcuts.dice" },
  { keys: ["m"], actionKey: "shortcuts.soundpad" },
  { keys: ["n"], actionKey: "shortcuts.newNote" },
];

/** A page's own shortcuts, by the segment after /campaign/<id>/. Handled by the page. */
export const PAGE_SHORTCUTS: Record<string, { titleKey: TranslationKey; shortcuts: Shortcut[] }> = {
  combat: { titleKey: "nav.combat", shortcuts: COMBAT_SHORTCUTS },
  documents: {
    titleKey: "nav.documents",
    shortcuts: [
      { keys: ["←", "PageUp"], actionKey: "shortcuts.pdfPrevious" },
      { keys: ["→", "PageDown"], actionKey: "shortcuts.pdfNext" },
    ],
  },
  "mind-map": {
    titleKey: "nav.mindMap",
    shortcuts: [
      { keys: ["Ctrl Z"], actionKey: "shortcuts.undo" },
      { keys: ["Ctrl Shift Z"], actionKey: "shortcuts.redo" },
      { keys: ["Delete"], actionKey: "shortcuts.deleteSelected" },
    ],
  },
};
