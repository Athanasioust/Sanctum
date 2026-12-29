"use client";

import { useState } from "react";
import { FileDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/i18n/i18n-provider";
import { attachmentName } from "@/lib/text/file-name";

/**
 * Download a character's PDF sheet. Fetched rather than linked so a failure
 * shows up as a toast instead of dumping a JSON error into a new tab.
 */
export function ExportSheetButton({ characterId }: { characterId: number }) {
  const t = useT();
  const [exporting, setExporting] = useState(false);

  async function exportSheet() {
    setExporting(true);
    try {
      const res = await fetch(`/api/characters/${characterId}/sheet`);
      if (!res.ok) {
        const message = await res
          .json()
          .then((body) => (typeof body?.error === "string" ? body.error : null))
          .catch(() => null);
        throw new Error(message ?? t("char.exportFailedStatus", { status: res.status }));
      }

      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = attachmentName(res, "character-sheet.pdf");
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(t("char.exported"));
      const missing: string[] = JSON.parse(decodeURIComponent(res.headers.get("X-Missing-Characters") ?? "[]"));
      if (missing.length > 0) {
        toast.warning(t("char.exportMissingLetters", { letters: missing.join(" ") }), { duration: 15_000 });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("char.exportFailed"));
    } finally {
      setExporting(false);
    }
  }

  return (
    <Button variant="outline" onClick={exportSheet} disabled={exporting}>
      <FileDown className="size-4" /> {exporting ? t("common.exporting") : t("char.exportPdf")}
    </Button>
  );
}
