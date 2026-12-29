"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { api } from "@/lib/client";
import { useT } from "@/components/i18n/i18n-provider";

export function DangerZone({
  campaignId,
  campaignName,
}: {
  campaignId: number;
  campaignName: string;
}) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function deleteCampaign() {
    try {
      await api.delete(`/api/campaigns/${campaignId}`);
      toast.success(t("campaign.deleted"));
      router.push("/");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("campaign.deleteFailed"));
    }
  }

  return (
    <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-5">
      <h3 className="font-heading text-lg font-semibold text-danger">{t("settings.danger")}</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        {t("settings.dangerHint")}
      </p>
      <Button variant="destructive" className="mt-4" onClick={() => setOpen(true)}>
        <Trash2 className="size-4" /> {t("campaign.delete")}
      </Button>

      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t("common.deleteQuoted", { name: campaignName })}
        description={t("settings.dangerBody")}
        confirmLabel={t("campaign.delete")}
        onConfirm={deleteCampaign}
      />
    </div>
  );
}
