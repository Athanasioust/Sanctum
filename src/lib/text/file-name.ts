/**
 * Names for exported files. Letters of every alphabet stay; only what Windows,
 * macOS or Linux don't allow in a file name is taken out.
 * (`safeFileName` in electron/handout-export.js follows the same rules.)
 */

export function fileNamePart(name: string, fallback: string): string {
  const cleaned = Array.from(
    name
      .normalize("NFC")
      .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  )
    // By character, so a cut never leaves half of one behind.
    .slice(0, 80)
    .join("")
    // Windows drops trailing dots and spaces; a leading dot hides the file.
    .replace(/^[. ]+|[. ]+$/g, "");
  return cleaned || fallback;
}

/**
 * `Content-Disposition` for a download (RFC 6266): the real name in
 * `filename*`, and plain ASCII in `filename` for a client that can't read it.
 */
export function attachment(fileName: string, asciiFallback: string): string {
  const ascii = /^[\x20-\x7e]+$/.test(fileName) && !/["\\%]/.test(fileName) ? fileName : asciiFallback;
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/** The file name a response carries, the real one first. */
export function attachmentName(res: Response, fallback: string): string {
  const header = res.headers.get("Content-Disposition") ?? "";
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded.trim());
    } catch {
      /* fall through to the plain name */
    }
  }
  return /filename="([^"]+)"/.exec(header)?.[1] ?? fallback;
}
