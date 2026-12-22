"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Keyboard } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { OPEN_DICE_EVENT } from "@/components/dice/dice-roller";
import { useT } from "@/components/i18n/i18n-provider";
import { OPEN_SOUNDPAD_EVENT } from "@/components/soundpad/soundpad-button";
import { useSoundpad } from "@/components/soundpad/soundpad-context";
import type { TranslationKey } from "@/lib/i18n";
import { globalKeyBlocked, shortcutKey } from "@/lib/keyboard";
import { CAMPAIGN_NAV } from "@/lib/nav";
import { GLOBAL_SHORTCUTS, PAGE_SHORTCUTS } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { SOUND_HOTKEYS } from "@/lib/validators";

/** Opens the shortcuts list, from the palette, the Help menu or a page. */
export const OPEN_SHORTCUTS_EVENT = "sanctum:open-shortcuts";

/** How long `g` waits for the letter of a section. */
const GO_WAIT_MS = 1500;

/**
 * The app-wide keyboard shortcuts and the "?" list of every shortcut that
 * works on the current page. A pop-out has no other pages to go to, so there
 * only `?` and the panel's own keys apply.
 */
export function KeyboardShortcuts({ campaignId, popout }: { campaignId: number; popout?: "combat" | "soundpad" }) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const soundpad = useSoundpad();
  const [open, setOpen] = useState(false);
  const goUntil = useRef(0);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_SHORTCUTS_EVENT, show);
    return () => window.removeEventListener(OPEN_SHORTCUTS_EVENT, show);
  }, []);

  useEffect(() => {
    // The letter after `g` is caught on its way down, before the page sees it:
    // "g d" must not open the dice roller too.
    function onCapture(event: KeyboardEvent) {
      if (Date.now() > goUntil.current || event.key === "Shift") return;
      goUntil.current = 0;
      if (event.shiftKey || globalKeyBlocked(event)) return;
      const letter = shortcutKey(event, { anyKey: true });
      if (!/^[a-z]$/.test(letter)) return;
      event.preventDefault();
      const item = CAMPAIGN_NAV.find((i) => i.goKey === letter);
      if (item) router.push(item.href(campaignId));
    }

    function onKeyDown(event: KeyboardEvent) {
      if (globalKeyBlocked(event)) return;
      const key = shortcutKey(event);
      if (key === "?") setOpen(true);
      else if (popout || event.shiftKey) return;
      else if (key === "g") goUntil.current = Date.now() + GO_WAIT_MS;
      else if (key === "d") window.dispatchEvent(new Event(OPEN_DICE_EVENT));
      else if (key === "m") window.dispatchEvent(new Event(OPEN_SOUNDPAD_EVENT));
      else if (key === "n") router.push(`/campaign/${campaignId}/notes?new=1`);
      else return;
      event.preventDefault();
    }

    window.addEventListener("keydown", onCapture, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onCapture, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [campaignId, popout, router]);

  // Only the section itself: the encounter builder, say, has no combat keys.
  const [, , , segment, subPage] = pathname.split("/");
  const page = PAGE_SHORTCUTS[popout ?? (subPage ? "" : (segment ?? ""))];
  const sounds = SOUND_HOTKEYS.flatMap((key) => {
    const owner = soundpad?.hotkeys.get(key);
    return owner ? [{ key, name: owner.name }] : [];
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl" data-testid="shortcuts">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="size-4 text-primary" /> {t("shortcuts.title")}
          </DialogTitle>
        </DialogHeader>
        <div className={cn("grid items-start gap-x-8 gap-y-5 text-sm", !popout && "sm:grid-cols-2")}>
          <div className="space-y-5">
            {page ? (
              <Group title={t(page.titleKey)}>
                {page.shortcuts.map((s) => (
                  <Row key={s.actionKey} keys={s.keys} action={t(s.actionKey)} />
                ))}
              </Group>
            ) : null}
            {popout ? null : (
              <Group title={t("shortcuts.everywhere")}>
                {GLOBAL_SHORTCUTS.map((s) => (
                  <Row key={s.actionKey} keys={s.keys} action={t(s.actionKey)} />
                ))}
              </Group>
            )}
            {soundpad ? (
              <Group title={t("nav.soundpad")}>
                {sounds.map((s) => (
                  <Row key={s.key} keys={[s.key]} action={s.name} />
                ))}
                {sounds.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{t("shortcuts.noSoundKeys")}</p>
                ) : null}
              </Group>
            ) : null}
          </div>
          {popout ? null : (
            <Group title={t("shortcuts.goTo")}>
              {CAMPAIGN_NAV.map((item) => (
                <Row key={item.labelKey} keys={["g", item.goKey]} action={t(item.labelKey as TranslationKey)} />
              ))}
            </Group>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{t("shortcuts.hint")}</p>
      </DialogContent>
    </Dialog>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      <dl className="space-y-1.5">{children}</dl>
    </section>
  );
}

function Row({ keys, action }: { keys: string[]; action: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="flex shrink-0 gap-1">
        {keys.map((k) => (
          <kbd key={k} className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs">
            {k}
          </kbd>
        ))}
      </dt>
      <dd className="min-w-0 break-words text-right text-muted-foreground">{action}</dd>
    </div>
  );
}
