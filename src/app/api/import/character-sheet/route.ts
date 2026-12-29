import { ApiError, apiRoute, json } from "@/lib/api";
import {
  mapSheetToCharacter,
  readSheetFields,
  NoFormFieldsError,
  PdfReadError,
} from "@/lib/pdf-character-sheet";

const MAX_BYTES = 20 * 1024 * 1024;

/**
 * Parse an uploaded 5e character sheet and return the extracted values for
 * review. Nothing is written here — the DM confirms the preview and the commit
 * route creates the character.
 */
export const POST = apiRoute(async (req) => {
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    throw new ApiError("Expected a file upload", 400);
  }

  const file = formData.get("file");
  if (!(file instanceof File)) throw new ApiError("err.noFile", 400);
  if (file.size === 0) throw new ApiError("err.emptyFile", 400);
  if (file.size > MAX_BYTES) throw new ApiError("err.pdfTooLarge", 413);

  const looksLikePdf =
    file.type === "application/pdf" || /\.pdf$/i.test(file.name ?? "");
  if (!looksLikePdf) throw new ApiError("err.onlyPdfSheets", 415);

  const bytes = new Uint8Array(await file.arrayBuffer());

  let fields;
  try {
    fields = await readSheetFields(bytes);
  } catch (err) {
    if (err instanceof NoFormFieldsError) throw new ApiError("err.flatSheet", 422);
    if (err instanceof PdfReadError) {
      throw new ApiError(
        "err.pdfUnreadable",
        400,
      );
    }
    throw err;
  }

  if (fields.text.size === 0) {
    throw new ApiError(
      "err.blankSheet",
      422,
    );
  }

  return json({ ...mapSheetToCharacter(fields), fileName: file.name });
});
