"use client";

import { useState } from "react";
import { format } from "date-fns";
import { DatabaseBackup, RotateCcw, Trash2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { api } from "@/lib/client";
import type { Backup } from "@/db/schema";
import { useT } from "@/components/i18n/i18n-provider";
import { dateLocale } from "@/lib/i18n/dates";
import type { Translate } from "@/lib/i18n";

/**
 * Labels are stored in English, so a backup made in one language still reads
 * right after switching; a label from anywhere else is shown as it is.
 */
function backupLabel(t: Translate, label: string | null): string {
  if (!label) return t("backup.one");
  if (label === "Manual backup") return t("backup.manual");
  if (label === "Auto-backup (startup)") return t("backup.automatic");
  if (label === "Before restore") return t("backup.beforeRestore");
  const version = /^Before update to (.+)$/.exec(label)?.[1];
  return version ? t("backup.beforeUpdate", { version }) : label;
}

export function BackupsManager({ initialBackups }: { initialBackups: Backup[] }) {
  const t = useT();
  const [backups, setBackups] = useState(initialBackups);
  const [creating, setCreating] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<Backup | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Backup | null>(null);

  async function create() {
    setCreating(true);
    try {
      const row = await api.post<Backup>("/api/backups", {});
      setBackups((prev) => [row, ...prev]);
      toast.success(t("backup.created"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("backup.createFailed"));
    } finally {
      setCreating(false);
    }
  }

  async function restore(backup: Backup) {
    try {
      await api.post(`/api/backups/${backup.id}/restore`);
      toast.success(t("backup.restored"), {
        duration: 8000,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("backup.restoreFailed"));
    }
  }

  async function remove(backup: Backup) {
    try {
      await api.delete(`/api/backups/${backup.id}`);
      setBackups((prev) => prev.filter((b) => b.id !== backup.id));
      toast.success(t("backup.deleted"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common.failedDelete"));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {t("backup.dailyHint")}
        </p>
        <Button onClick={create} disabled={creating} variant="outline">
          <Plus className="size-4" /> {creating ? t("backup.working") : t("backup.now")}
        </Button>
      </div>

      {backups.length === 0 ? (
        <EmptyState icon={DatabaseBackup} title={t("backup.none")} description={t("backup.noneHint")} />
      ) : (
        <div className="space-y-2">
          {backups.map((b) => (
            <div key={b.id} className="flex items-center justify-between rounded-lg border border-border bg-card p-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{backupLabel(t, b.label)}</p>
                <p className="text-xs text-muted-foreground">
                  {format(new Date(b.createdAt), "PPp", { locale: dateLocale(t.locale) })} · {b.filePath}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button size="sm" variant="outline" onClick={() => setRestoreTarget(b)}>
                  <RotateCcw className="size-4" /> {t("backup.restore")}
                </Button>
                <Button size="icon" variant="ghost" className="text-muted-foreground hover:text-danger" onClick={() => setDeleteTarget(b)} aria-label={t("backup.delete")}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!restoreTarget}
        onOpenChange={(o) => !o && setRestoreTarget(null)}
        title={t("backup.restoreTitle")}
        description={t("backup.restoreBody")}
        confirmLabel={t("backup.restore")}
        destructive={false}
        onConfirm={() => {
          if (restoreTarget) return restore(restoreTarget);
        }}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={t("backup.deleteTitle")}
        description={t("backup.deleteBody")}
        onConfirm={() => {
          if (deleteTarget) return remove(deleteTarget);
        }}
      />
    </div>
  );
}
