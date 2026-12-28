"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { useT } from "@/components/i18n/i18n-provider";
import { api } from "@/lib/client";

/**
 * Tells the DM when Sanctum updated the database without managing to copy it
 * first. Stays until closed, and comes back on the next launch if it wasn't.
 */
export function BackupNoticeOnLaunch() {
  const t = useT();
  const pathname = usePathname();
  const skip =
    pathname.startsWith("/screen") || pathname.startsWith("/popout") || pathname.startsWith("/print");

  useEffect(() => {
    if (skip) return;
    let cancelled = false;
    api
      .get<{ preUpdateBackupFailed: boolean }>("/api/backups/notice")
      .then(({ preUpdateBackupFailed }) => {
        if (cancelled || !preUpdateBackupFailed) return;
        toast.warning(t("backup.preUpdateFailedTitle"), {
          id: "pre-update-backup-failed",
          description: t("backup.preUpdateFailedBody"),
          duration: Infinity,
          closeButton: true,
          onDismiss: () => {
            api.delete("/api/backups/notice").catch(() => {});
          },
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [skip, t]);

  return null;
}
