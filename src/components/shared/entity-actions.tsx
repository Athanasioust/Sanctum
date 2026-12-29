"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MoreVertical, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { api } from "@/lib/client";
import { useT } from "@/components/i18n/i18n-provider";

/** The kinds of record that have their own "Delete this …?" sentence. */
export type DeleteKind =
  | "character"
  | "npc"
  | "template"
  | "shop"
  | "location"
  | "session"
  | "event"
  | "faction"
  | "rollTable"
  | "savedEncounter"
  | "encounter"
  | "item"
  | "spell"
  | "feat"
  | "note";

/**
 * Reusable Edit/Delete actions menu for an entity. After deleting it either
 * redirects (e.g. back to a list) or refreshes the current route.
 */
export function EntityActions({
  editHref,
  deleteEndpoint,
  kind,
  redirectTo,
  size = "icon",
  align = "end",
}: {
  editHref?: string;
  deleteEndpoint: string;
  /** What is being deleted, for the confirmation and the toast. */
  kind: DeleteKind;
  redirectTo?: string;
  size?: "icon" | "sm";
  align?: "start" | "end";
}) {
  const t = useT();
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function handleDelete() {
    try {
      await api.delete(deleteEndpoint);
      toast.success(t(`delete.${kind}.done`));
      if (redirectTo) router.push(redirectTo);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common.failedDelete"));
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {size === "icon" ? (
            <Button size="icon" variant="secondary" className="size-8" aria-label={t("common.actions")}>
              <MoreVertical className="size-4" />
            </Button>
          ) : (
            <Button size="sm" variant="outline">
              <MoreVertical className="size-4" />
              {t("common.actions")}
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align={align}>
          {editHref ? (
            <DropdownMenuItem asChild>
              <Link href={editHref}>
                <Pencil className="size-4" />
                {t("action.edit")}
              </Link>
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            variant="destructive"
            onSelect={(e) => {
              e.preventDefault();
              setConfirmOpen(true);
            }}
          >
            <Trash2 className="size-4" />
            {t("action.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t(`delete.${kind}.title`)}
        description={t("common.actionCannotUndo")}
        confirmLabel={t("action.delete")}
        onConfirm={handleDelete}
      />
    </>
  );
}
