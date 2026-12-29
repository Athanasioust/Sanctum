"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api } from "@/lib/client";
import { DEFAULT_CUSTOM_CALENDAR } from "@/lib/constants";
import { useT } from "@/components/i18n/i18n-provider";

type Campaign = { id: number };

/** Dispatch on `window` to open the new-campaign dialog from elsewhere. */
export const OPEN_CREATE_CAMPAIGN_EVENT = "sanctum:create-campaign";

export function CreateCampaignDialog({ trigger }: { trigger?: React.ReactNode }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [setting, setSetting] = useState("");
  const [calendarType, setCalendarType] = useState<"real" | "custom">("real");
  const [error, setError] = useState<string | null>(null);

  // The first-run welcome's "Start my own campaign" opens this dialog.
  useEffect(() => {
    const openDialog = () => setOpen(true);
    window.addEventListener(OPEN_CREATE_CAMPAIGN_EVENT, openDialog);
    return () => window.removeEventListener(OPEN_CREATE_CAMPAIGN_EVENT, openDialog);
  }, []);

  function reset() {
    setName("");
    setDescription("");
    setSetting("");
    setCalendarType("real");
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError(t("campaign.nameRequired"));
      return;
    }
    setPending(true);
    setError(null);
    try {
      const campaign = await api.post<Campaign>("/api/campaigns", {
        name: name.trim(),
        description,
        setting,
        inWorldCalendarType: calendarType,
        customCalendarConfig:
          calendarType === "custom" ? DEFAULT_CUSTOM_CALENDAR : null,
      });
      toast.success(t("campaign.created"));
      setOpen(false);
      reset();
      router.push(`/campaign/${campaign.id}`);
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : t("campaign.createFailed");
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <Plus className="size-4" />
            {t("campaign.new")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{t("campaign.createTitle")}</DialogTitle>
            <DialogDescription>
              {t("campaign.createHint")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="campaign-name">
                {t("common.name")} <span className="text-danger">*</span>
              </Label>
              <Input
                id="campaign-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("campaign.namePlaceholder")}
                autoFocus
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="campaign-setting">{t("campaign.setting")}</Label>
              <Input
                id="campaign-setting"
                value={setting}
                onChange={(e) => setSetting(e.target.value)}
                placeholder={t("campaign.settingPlaceholder")}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="campaign-description">{t("common.description")}</Label>
              <Textarea
                id="campaign-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t("campaign.summaryPlaceholder")}
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="campaign-calendar">{t("nav.calendar")}</Label>
              <Select
                value={calendarType}
                onValueChange={(v) => setCalendarType(v as "real" | "custom")}
              >
                <SelectTrigger id="campaign-calendar" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="real">{t("calendar.realWorld")}</SelectItem>
                  <SelectItem value="custom">{t("campaign.customCalendar")}</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {calendarType === "custom"
                  ? t("campaign.customCalendarOn")
                  : t("campaign.customCalendarOff")}
              </p>
            </div>

            {error ? <p className="text-sm text-danger">{error}</p> : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              {t("action.cancel")}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? t("common.creating") : t("campaign.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
