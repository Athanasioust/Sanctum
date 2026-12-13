/**
 * Secret blocks: DM-only passages inside Markdown that players may otherwise
 * see (a revealed handout, an atlas marker's description).
 *
 *     :::secret
 *     The letter is a forgery. Strahd wrote it.
 *     :::
 *
 * The DM's views render them in a "DM only" box (see `renderMarkdown`).
 * Everything built for players runs the text through `stripSecrets` on the
 * server first, so a secret is absent from what is sent, not hidden by CSS.
 *
 * Fails closed: a block that is opened and never closed runs to the end of
 * the text, so a typo hides too much rather than leaking. Blocks don't nest;
 * the first closing line ends the block. No server or browser APIs here.
 */

const OPEN = /^[ \t]*:::[ \t]*secret[ \t]*$/i;
const CLOSE = /^[ \t]*:::[ \t]*$/;

export type MarkdownSegment = { secret: boolean; text: string };

/** Split Markdown into public and secret runs, in order. Marker lines are dropped. */
export function splitSecrets(markdown: string): MarkdownSegment[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const segments: MarkdownSegment[] = [];
  let current: string[] = [];
  let inSecret = false;
  const flush = () => {
    if (current.length > 0 || inSecret) segments.push({ secret: inSecret, text: current.join("\n") });
    current = [];
  };
  for (const line of lines) {
    if (!inSecret && OPEN.test(line)) {
      flush();
      inSecret = true;
    } else if (inSecret && CLOSE.test(line)) {
      flush();
      inSecret = false;
    } else {
      current.push(line);
    }
  }
  flush();
  return segments;
}

export function hasSecrets(markdown: string): boolean {
  return splitSecrets(markdown).some((s) => s.secret);
}

/** The Markdown with every secret block (and its marker lines) removed. */
export function stripSecrets(markdown: string): string {
  if (!/:::/.test(markdown)) return markdown;
  return splitSecrets(markdown)
    .filter((s) => !s.secret)
    .map((s) => s.text)
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
