"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Music, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ChannelMixer } from "@/components/soundpad/channel-mixer";
import { SOUND_LIBRARY_CHANGED_EVENT, useSoundpad } from "@/components/soundpad/soundpad-context";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import type { SoundAsset } from "@/db/schema";
import { useT } from "@/components/i18n/i18n-provider";

/** Opens the floating mixer. */
export const OPEN_SOUNDPAD_EVENT = "sanctum:open-soundpad";

/**
 * The floating mixer, sitting beside the dice roller and rules reference.
 * Available on every campaign page so the DM can duck the music mid-scene
 * without leaving the combat tracker.
 */
export function SoundpadButton({ campaignId }: { campaignId: number }) {
  const t = useT();
  const soundpad = useSoundpad();
  const [open, setOpen] = useState(false);
  const [assets, setAssets] = useState<SoundAsset[]>([]);

  const load = useCallback(async () => {
    try {
      setAssets(await api.get<SoundAsset[]>(`/api/sound-assets?campaignId=${campaignId}`));
    } catch {
      // Leave the last known library in place.
    }
  }, [campaignId]);

  // Refresh when the soundpad page edits the library. The initial load happens
  // when the panel is opened (see onOpenChange) rather than on mount, so the
  // library is only fetched when it's about to be shown.
  useEffect(() => {
    function onChanged() {
      void load();
    }
    window.addEventListener(SOUND_LIBRARY_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(SOUND_LIBRARY_CHANGED_EVENT, onChanged);
  }, [load]);

  useEffect(() => {
    function onOpen() {
      setOpen(true);
      void load();
    }
    window.addEventListener(OPEN_SOUNDPAD_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SOUNDPAD_EVENT, onOpen);
  }, [load]);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) void load();
      }}
    >
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" title={t("nav.soundpad")} aria-label={t("nav.soundpad")}>
          <Music className={cn("size-4", soundpad?.anyPlaying && "text-primary")} />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full max-w-sm overflow-y-auto">
        <SheetHeader className="mb-2">
          <SheetTitle className="flex items-center gap-2">
            <Music className="size-4 text-primary" /> {t("nav.soundpad")}
          </SheetTitle>
        </SheetHeader>
        <div className="space-y-3 px-4 pb-4">
          <ChannelMixer assets={assets} />
          <Button variant="outline" size="sm" className="w-full" asChild>
            <Link href={`/campaign/${campaignId}/soundpad`} onClick={() => setOpen(false)}>
              <Settings2 className="size-3.5" /> {t("sound.manage")}
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
