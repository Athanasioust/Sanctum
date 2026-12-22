"use client";

import { Slider } from "@/components/ui/slider";
import { useSoundpad } from "@/components/soundpad/soundpad-context";
import { useT } from "@/components/i18n/i18n-provider";
import { MAX_FADE_SECONDS } from "@/lib/soundpad/settings";

/** How long music and ambience take to change. 0 switches at once. */
export function CrossfadeSetting() {
  const t = useT();
  const soundpad = useSoundpad();
  if (!soundpad) return null;
  const { fadeSeconds, setFadeSeconds } = soundpad;
  return (
    <div className="mt-3 rounded-xl border border-border bg-card p-3">
      <div className="mb-2 flex items-center justify-between text-sm font-medium">
        {t("soundpad.crossfade")}
        <span className="text-xs font-normal tabular-nums text-muted-foreground">
          {fadeSeconds === 0
            ? t("soundpad.crossfadeOff")
            : t("soundpad.crossfadeSeconds").replace("{n}", String(fadeSeconds))}
        </span>
      </div>
      <Slider
        value={[fadeSeconds]}
        min={0}
        max={MAX_FADE_SECONDS}
        step={0.5}
        onValueChange={([v]) => setFadeSeconds(v)}
        aria-label={t("soundpad.crossfade")}
      />
      <p className="mt-2 text-xs text-muted-foreground">{t("soundpad.crossfadeHint")}</p>
    </div>
  );
}
