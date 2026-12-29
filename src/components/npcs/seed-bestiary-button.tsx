"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/client";
import { useT } from "@/components/i18n/i18n-provider";

/** One-click import of the bundled SRD monster templates into the Bestiary. */
export function SeedBestiaryButton({
  campaignId,
  variant = "outline",
}: {
  campaignId: number;
  variant?: "default" | "outline";
}) {
  const t = useT();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function seed() {
    setPending(true);
    try {
      const res = await api.post<{ added: number; skipped: number }>(
        `/api/campaigns/${campaignId}/seed-bestiary`,
      );
      if (res.added > 0) {
        toast.success(t.n("npc.srdAdded", res.added));
      } else {
        toast.info(t("npc.srdAll"));
      }
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("npc.srdFailed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Button variant={variant} onClick={seed} disabled={pending}>
      <Sparkles className="size-4" /> {pending ? t("common.adding") : t("npc.srdAdd")}
    </Button>
  );
}
