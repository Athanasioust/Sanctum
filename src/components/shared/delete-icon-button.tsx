"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/i18n-provider";
import type { DeleteKind } from "@/components/shared/entity-actions";

/**
 * Standard destructive icon button: a ghost trash button that always asks for
 * confirmation before running `onConfirm`. Use this for inline row/list deletes
 * so every destructive action across the app behaves and looks the same.
 */
export function DeleteIconButton({
  onConfirm,
  kind = "item",
  title,
  description,
  buttonClassName,
}: {
  onConfirm: () => void | Promise<void>;
  /** What is being deleted, for the default confirm title and aria-label. */
  kind?: DeleteKind;
  title?: string;
  description?: React.ReactNode;
  buttonClassName?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const question = title ?? t(`delete.${kind}.title`);
  return (
    <>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className={cn("size-8 text-muted-foreground hover:text-danger", buttonClassName)}
        onClick={() => setOpen(true)}
        aria-label={question}
      >
        <Trash2 className="size-4" />
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={question}
        description={description ?? t("common.cannotUndo")}
        confirmLabel={t("action.delete")}
        onConfirm={onConfirm}
      />
    </>
  );
}
