/**
 * Text folding for search and filter boxes: case, accents and the Greek final
 * sigma don't count, so "μαχη" finds "Μάχη", "λυρος" finds "ΛΥΡΟΣ" and "senor"
 * finds "Señor".
 */

/** Letters that don't come apart into a base letter and a mark. */
const LETTERS: Record<string, string> = { ς: "σ", ß: "ss", æ: "ae", œ: "oe", ø: "o", ł: "l", đ: "d", ı: "i" };

function foldChar(ch: string): string {
  const bare = ch.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\p{M}/gu, "");
  return LETTERS[bare] ?? bare;
}

const ASCII = /^[\x00-\x7f]*$/;

export function fold(text: string): string {
  if (ASCII.test(text)) return text.toLowerCase();
  let out = "";
  for (const ch of text) out += foldChar(ch);
  return out;
}

/** Does `text` contain `foldedQuery`, a query that has been through `fold`? */
export function foldedIncludes(text: string | null | undefined, foldedQuery: string): boolean {
  return fold(text ?? "").includes(foldedQuery);
}

/**
 * Where `foldedQuery` stands in the original text. Folding can change the
 * length ("ß", or an accent stored as its own character), so an index into the
 * folded text is not an index into the original.
 */
export function findFolded(text: string, foldedQuery: string): { start: number; end: number } | null {
  let folded = "";
  // For every folded character, the original character it came from.
  const starts: number[] = [];
  const ends: number[] = [];
  let at = 0;
  for (const ch of text) {
    const f = foldChar(ch);
    for (let i = 0; i < f.length; i++) {
      starts.push(at);
      ends.push(at + ch.length);
    }
    // A mark that folded away belongs to the letter before it.
    if (!f && ends.length) ends[ends.length - 1] = at + ch.length;
    folded += f;
    at += ch.length;
  }
  const i = folded.indexOf(foldedQuery);
  if (i < 0 || !foldedQuery) return null;
  return { start: starts[i], end: ends[i + foldedQuery.length - 1] };
}
