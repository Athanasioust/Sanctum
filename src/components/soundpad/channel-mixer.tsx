"use client";

import { Music, Pause, Play, Square, Volume2, Wind, X, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { HotkeyBadge } from "@/components/soundpad/hotkey-menu";
import { LOOP_CHANNELS, useSoundpad } from "@/components/soundpad/soundpad-context";
import type { MixerChannel } from "@/lib/soundpad/mixer";
import { cn } from "@/lib/utils";
import type { SoundAsset, SoundCategory } from "@/db/schema";
import { useT } from "@/components/i18n/i18n-provider";
import type { TranslationKey } from "@/lib/i18n";

export const CHANNEL_META: Record<
  SoundCategory,
  { labelKey: TranslationKey; icon: typeof Music; hintKey: TranslationKey }
> = {
  music: { labelKey: "sound.music", icon: Music, hintKey: "sound.musicHint" },
  ambience: { labelKey: "sound.ambience", icon: Wind, hintKey: "sound.ambienceHint" },
  sfx: { labelKey: "sound.sfx", icon: Zap, hintKey: "sound.sfxHint" },
};

/**
 * The channel faders. Rendered both in the floating soundpad panel and on the
 * soundpad page — both read the same engine, so they always agree.
 */
export function ChannelMixer({ assets }: { assets: SoundAsset[] }) {
  const t = useT();
  const soundpad = useSoundpad();
  if (!soundpad) return null;

  return (
    <div className="space-y-3">
      {LOOP_CHANNELS.map((category) => (
        <LoopChannel
          key={category}
          category={category}
          assets={assets.filter((a) => a.category === category)}
        />
      ))}

      <SfxChannel assets={assets.filter((a) => a.category === "sfx")} />

      {soundpad.anyPlaying && (
        <Button variant="outline" size="sm" className="w-full" onClick={soundpad.stopAll}>
          <Square className="size-3.5" /> {t("sound.stopAll")}
        </Button>
      )}
    </div>
  );
}

function LoopChannel({
  category,
  assets,
}: {
  category: MixerChannel;
  assets: SoundAsset[];
}) {
  const t = useT();
  const soundpad = useSoundpad();
  if (!soundpad) return null;

  const state = soundpad.channels[category];
  const meta = CHANNEL_META[category];

  return (
    <div
      className={cn(
        "rounded-xl border p-3",
        state.playing ? "border-primary/50 bg-primary/5" : "border-border bg-card",
      )}
    >
      <div className="mb-2 flex items-center gap-2">
        <meta.icon className={cn("size-4", state.playing ? "text-primary" : "text-muted-foreground")} />
        <span className="text-sm font-medium">{t(meta.labelKey)}</span>
        {state.playing && (
          <span className="ml-auto text-xs text-primary">{t("sound.playing")}</span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Select
          value={state.asset ? String(state.asset.id) : "none"}
          onValueChange={(v) =>
            soundpad.play(category, v === "none" ? null : assets.find((a) => String(a.id) === v) ?? null)
          }
        >
          <SelectTrigger className="h-8 min-w-0 flex-1">
            <SelectValue placeholder={assets.length ? t("sound.chooseTrack") : t("sound.nothing")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{t("common.none")}</SelectItem>
            {assets.map((asset) => (
              <SelectItem key={asset.id} value={String(asset.id)}>
                {asset.name} <HotkeyBadge target={{ type: "sound", id: asset.id }} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          size="icon-sm"
          variant={state.playing ? "default" : "outline"}
          onClick={() => soundpad.toggle(category)}
          disabled={!state.asset}
          aria-label={state.playing ? t("sound.pause", { channel: t(meta.labelKey) }) : t("sound.play", { channel: t(meta.labelKey) })}
        >
          {state.playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
        </Button>
        {state.asset && (
          <Button
            size="icon-sm"
            variant="ghost"
            onClick={() => soundpad.play(category, null)}
            aria-label={t("sound.clear", { channel: t(meta.labelKey) })}
          >
            <X className="size-3.5" />
          </Button>
        )}
      </div>

      <div className="mt-2.5 flex items-center gap-2">
        <Volume2 className="size-3.5 shrink-0 text-muted-foreground" />
        <Slider
          value={[Math.round(state.volume * 100)]}
          min={0}
          max={100}
          step={1}
          onValueChange={([v]) => soundpad.setVolume(category, v / 100)}
          aria-label={t("sound.volume", { channel: t(meta.labelKey) })}
        />
        <span className="w-8 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
          {Math.round(state.volume * 100)}
        </span>
      </div>
    </div>
  );
}

function SfxChannel({ assets }: { assets: SoundAsset[] }) {
  const t = useT();
  const soundpad = useSoundpad();
  if (!soundpad) return null;

  const meta = CHANNEL_META.sfx;
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <div className="mb-2 flex items-center gap-2">
        <meta.icon className="size-4 text-muted-foreground" />
        <span className="text-sm font-medium">{t(meta.labelKey)}</span>
      </div>

      {assets.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {t("sound.sfxEmpty")}
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {assets.map((asset) => (
            <Button
              key={asset.id}
              size="sm"
              variant="outline"
              onClick={() => soundpad.fire(asset)}
            >
              {asset.name} <HotkeyBadge target={{ type: "sound", id: asset.id }} />
            </Button>
          ))}
        </div>
      )}

      <div className="mt-2.5 flex items-center gap-2">
        <Volume2 className="size-3.5 shrink-0 text-muted-foreground" />
        <Slider
          value={[Math.round(soundpad.channels.sfx.volume * 100)]}
          min={0}
          max={100}
          step={1}
          onValueChange={([v]) => soundpad.setVolume("sfx", v / 100)}
          aria-label={t("sound.volume", { channel: t("sound.sfx") })}
        />
        <span className="w-8 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
          {Math.round(soundpad.channels.sfx.volume * 100)}
        </span>
      </div>
    </div>
  );
}
