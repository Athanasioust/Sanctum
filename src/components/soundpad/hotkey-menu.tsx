"use client";

import { Keyboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSoundpad, type HotkeyTarget } from "@/components/soundpad/soundpad-context";
import { useT } from "@/components/i18n/i18n-provider";
import { SOUND_HOTKEYS } from "@/lib/validators";

/** The key a sound answers to, drawn as a key. Nothing if it has none. */
export function HotkeyBadge({ target }: { target: HotkeyTarget }) {
  const key = useSoundpad()?.hotkeyFor(target);
  return key ? (
    <kbd className="rounded border border-border bg-muted px-1.5 text-xs font-medium text-muted-foreground">{key}</kbd>
  ) : null;
}

/** Shows a sound's number key and picks another. Keys in use name their owner. */
export function HotkeyMenu({ target, name }: { target: HotkeyTarget; name: string }) {
  const t = useT();
  const soundpad = useSoundpad();
  if (!soundpad) return null;
  const current = soundpad.hotkeyFor(target);
  const label = t("soundpad.hotkeyFor").replace("{name}", name);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon-sm" variant="ghost" title={label} aria-label={current ? `${label}: ${current}` : label}>
          {current ? <HotkeyBadge target={target} /> : <Keyboard className="size-3.5 text-muted-foreground" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-w-64">
        <DropdownMenuLabel>{t("soundpad.hotkey")}</DropdownMenuLabel>
        {SOUND_HOTKEYS.map((key) => (
          <DropdownMenuItem key={key} onSelect={() => void soundpad.assignHotkey(target, key)}>
            <span className="w-4 font-medium tabular-nums">{key}</span>
            <span className="truncate text-muted-foreground">{soundpad.hotkeys.get(key)?.name}</span>
          </DropdownMenuItem>
        ))}
        {current ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void soundpad.assignHotkey(target, null)}>
              {t("soundpad.hotkeyNone")}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
