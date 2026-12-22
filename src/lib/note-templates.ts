import type { Translate, TranslationKey } from "@/lib/i18n";

/**
 * The built-in starting points for a note. Titles and bodies live in the
 * dictionaries, so a template is created in the DM's language; what comes out
 * is an ordinary note with no tie to the template.
 */
export const NOTE_TEMPLATES = ["prep", "recap", "npc", "location", "shop"] as const;
export type NoteTemplate = (typeof NOTE_TEMPLATES)[number];

export function noteTemplateTitle(t: Translate, template: NoteTemplate): string {
  return t(`noteTemplate.${template}.title` satisfies TranslationKey);
}

export function noteFromTemplate(t: Translate, template: NoteTemplate) {
  return {
    title: noteTemplateTitle(t, template),
    content: t(`noteTemplate.${template}.body` satisfies TranslationKey),
  };
}
