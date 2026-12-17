"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Dices, Minus, Plus, Swords, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { api } from "@/lib/client";
import {
  CONTROL_LIMITS,
  DIE_SIDES,
  DiceError,
  composeFormula,
  effectiveFormula,
  formulaProblem,
  modeSuffix,
  modifierSuffix,
  parseSimpleFormula,
  roll,
  type RollMode,
  type RollResult,
  type SimpleFormula,
} from "@/lib/dice";
import { useT } from "@/components/i18n/i18n-provider";
import type { Translate, TranslationKey } from "@/lib/i18n";
import { SavedRolls } from "./saved-rolls";
import { DiceTray } from "./dice-tray";
import { cn } from "@/lib/utils";
import type { Encounter } from "@/db/schema";

/** Dispatched to roll from anywhere (character sheets, stat blocks, palette). */
export const ROLL_DICE_EVENT = "sanctum:roll-dice";
/** Dispatched to open the dice panel without rolling (the combat "d" shortcut). */
export const OPEN_DICE_EVENT = "sanctum:open-dice";
/** Dispatched after a roll is written to the combat log, so the tracker reloads. */
export const COMBAT_LOG_ADDED_EVENT = "sanctum:combat-log-added";

export type DiceRequest = {
  formula: string;
  /** What's being rolled, e.g. "Perception" or "Longsword damage". */
  label?: string;
  mode?: RollMode;
  /** Attribute the combat-log entry to a combatant. */
  actorName?: string;
};

/**
 * Roll from anywhere in the app. The global panel picks this up, opens, rolls,
 * and logs to the active encounter if there is one.
 */
export function rollDice(request: DiceRequest) {
  window.dispatchEvent(new CustomEvent<DiceRequest>(ROLL_DICE_EVENT, { detail: request }));
}

type HistoryEntry = {
  id: number;
  result: RollResult;
  label?: string;
  logged: boolean;
  /** Show this roll with the animated dice tray (the setting was on, motion allowed). */
  animate: boolean;
};

/** The system's "reduce motion" preference, live. Animated dice are skipped while it's set. */
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

const MODES: { value: RollMode; label: TranslationKey; hint: TranslationKey }[] = [
  { value: "disadvantage", label: "dice.mode.disadvantage", hint: "dice.mode.disadvantageHint" },
  { value: "normal", label: "dice.mode.normal", hint: "dice.mode.normalHint" },
  { value: "advantage", label: "dice.mode.advantage", hint: "dice.mode.advantageHint" },
];

/** Fill `{name}` placeholders in a translated string. */
function fill(text: string, params: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params ? String(params[key]) : match,
  );
}

/** A parse error in the reader's language. */
export function diceErrorText(t: Translate, err: DiceError): string {
  return fill(t(`dice.error.${err.code}` as TranslationKey), err.params);
}

/** " (adv)" / " (dis)" after a formula, translated; nothing for a normal roll. */
function modeLabel(t: Translate, mode: RollMode): string {
  if (mode === "advantage") return t("dice.suffix.advantage");
  if (mode === "disadvantage") return t("dice.suffix.disadvantage");
  return "";
}

let nextEntryId = 1;

export function DiceRoller({ campaignId }: { campaignId: number }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  const [formula, setFormula] = useState("1d20");
  const [count, setCount] = useState(1);
  const [sides, setSides] = useState(20);
  const [modifier, setModifier] = useState(0);
  const [mode, setMode] = useState<RollMode>("normal");
  /**
   * Who owns the FORMULA field. The structured controls (dice, die, modifier)
   * own it until the DM types something they can't represent (`4d6kh3`, `d%`);
   * from then on it's "custom" and only a control change takes it back. Typing
   * something they *can* represent (`3d8+2`) just moves the controls to match.
   * Roll mode never touches the text: it's applied on top at roll time, to
   * custom formulas too, and shown as "rolls as 2d20kh1 + 3" underneath.
   */
  const [custom, setCustom] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  /** The "Animated dice" setting (app-wide, on by default). */
  const [animated, setAnimated] = useState(true);
  const reducedMotion = useReducedMotion();
  /** The latest roll whose dice have finished landing (or were skipped). */
  const [settledId, setSettledId] = useState<number | null>(null);

  // Read the saved preference once the panel is first opened.
  const settingsLoaded = useRef(false);
  useEffect(() => {
    if (!open || settingsLoaded.current) return;
    settingsLoaded.current = true;
    api
      .get<{ animated: boolean }>("/api/dice-settings")
      .then((s) => setAnimated(s.animated))
      .catch(() => {
        // Keep the default; the roller works either way.
      });
  }, [open]);

  async function changeAnimated(next: boolean) {
    setAnimated(next);
    try {
      await api.patch("/api/dice-settings", { animated: next });
    } catch {
      toast.error(t("dice.animatedSaveFailed"));
    }
  }

  // Read inside the event handler, which is registered once — refs keep it from
  // rolling with a stale modifier/mode after the user changes them.
  const modeRef = useRef(mode);
  const modifierRef = useRef(modifier);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    modifierRef.current = modifier;
  }, [modifier]);

  /**
   * Write a roll to the active encounter's combat log, if one is running.
   * Returns true when it was logged. The active encounter is looked up per roll
   * rather than cached so the log lands on the right encounter and round.
   */
  const logToCombat = useCallback(
    async (result: RollResult, label?: string, actorName?: string) => {
      try {
        const encounters = await api.get<Encounter[]>(
          `/api/encounters?campaignId=${campaignId}`,
        );
        const active = encounters.find((e) => e.status === "active");
        if (!active) return false;

        const action = `${label ? `${label}: ` : ""}${result.formula}${modeSuffix(
          result.mode,
        )} → ${result.total}`;
        await api.post("/api/combat-log", {
          encounterId: active.id,
          round: active.roundNumber,
          actorName: (actorName ?? "").slice(0, 120),
          action: action.slice(0, 200),
          details: result.breakdown.slice(0, 2000),
        });
        window.dispatchEvent(new Event(COMBAT_LOG_ADDED_EVENT));
        return true;
      } catch {
        // A roll is still a valid roll if the log write fails — don't lose it.
        return false;
      }
    },
    [campaignId],
  );

  const performRoll = useCallback(
    (raw: string, rollMode: RollMode, label?: string, actorName?: string) => {
      let result: RollResult;
      try {
        result = roll(raw, rollMode);
      } catch (err) {
        toast.error(err instanceof DiceError ? diceErrorText(t, err) : t("dice.invalid"));
        return;
      }

      const id = nextEntryId++;
      // The result is final here: history and the combat log get it now, and
      // the tray (if any) only animates its way to it.
      const animate = animated && !reducedMotion;
      setHistory((prev) => [{ id, result, label, logged: false, animate }, ...prev].slice(0, 25));

      void logToCombat(result, label, actorName).then((logged) => {
        if (logged) {
          setHistory((prev) =>
            prev.map((e) => (e.id === id ? { ...e, logged: true } : e)),
          );
        }
      });
    },
    [logToCombat, t, animated, reducedMotion],
  );

  /**
   * Take a formula from outside the controls (typed, or sent by a sheet's roll
   * button): the controls follow it when they can express it, otherwise the
   * field becomes custom and is left alone.
   */
  const adoptFormula = useCallback((next: string) => {
    setFormula(next);
    const simple = parseSimpleFormula(next);
    if (simple) {
      setCount(simple.count);
      setSides(simple.sides);
      setModifier(simple.modifier);
      setCustom(false);
    } else {
      setCustom(true);
    }
  }, []);

  // Contextual rolls dispatched from sheets and stat blocks.
  useEffect(() => {
    function onRollRequest(event: Event) {
      const detail = (event as CustomEvent<DiceRequest>).detail;
      if (!detail?.formula) return;
      const rollMode = detail.mode ?? modeRef.current;
      adoptFormula(detail.formula);
      setOpen(true);
      performRoll(detail.formula, rollMode, detail.label, detail.actorName);
    }
    window.addEventListener(ROLL_DICE_EVENT, onRollRequest);
    return () => window.removeEventListener(ROLL_DICE_EVENT, onRollRequest);
  }, [performRoll, adoptFormula]);

  useEffect(() => {
    const openPanel = () => setOpen(true);
    window.addEventListener(OPEN_DICE_EVENT, openPanel);
    return () => window.removeEventListener(OPEN_DICE_EVENT, openPanel);
  }, []);

  const problem = formulaProblem(formula);
  const inputError = problem ? diceErrorText(t, problem) : null;
  const latest = history[0];

  const effective = effectiveFormula(formula, mode);

  /** A structured control changed: it (re)takes the formula and rewrites it. */
  function setControls(patch: Partial<SimpleFormula>): string {
    const next = composeFormula({ count, sides, modifier, ...patch });
    if (patch.count !== undefined) setCount(patch.count);
    if (patch.sides !== undefined) setSides(patch.sides);
    if (patch.modifier !== undefined) setModifier(patch.modifier);
    setFormula(next);
    setCustom(false);
    return next;
  }

  function rollQuickDie(die: number) {
    performRoll(setControls({ sides: die }), mode);
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" title={t("dice.open")} aria-label={t("dice.open")}>
          <Dices className="size-4" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        className="w-full max-w-sm overflow-y-auto"
        closeLabel={t("action.close")}
      >
        <SheetHeader className="mb-2">
          <SheetTitle className="flex items-center gap-2">
            <Dices className="size-4 text-primary" /> {t("dice.title")}
          </SheetTitle>
        </SheetHeader>

        <div className="space-y-4 px-4 pb-4">
          {/* Quick dice */}
          <div>
            <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">
              {t("dice.quickRoll")}
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {DIE_SIDES.map((die) => (
                <Button
                  key={die}
                  variant={!custom && die === sides ? "default" : "outline"}
                  aria-pressed={!custom && die === sides}
                  onClick={() => rollQuickDie(die)}
                  title={fill(t("dice.rollTitle"), {
                    formula: `${count}d${die}${modifierSuffix(modifier)}`,
                  })}
                >
                  d{die}
                </Button>
              ))}
            </div>
          </div>

          {/* Count + modifier steppers */}
          <div className="grid grid-cols-2 gap-3">
            <Stepper
              label={t("dice.count")}
              value={count}
              min={CONTROL_LIMITS.count.min}
              max={CONTROL_LIMITS.count.max}
              onChange={(v) => setControls({ count: v })}
              format={(v) => `${v}`}
            />
            <Stepper
              label={t("dice.modifier")}
              value={modifier}
              min={CONTROL_LIMITS.modifier.min}
              max={CONTROL_LIMITS.modifier.max}
              onChange={(v) => setControls({ modifier: v })}
              format={(v) => (v > 0 ? `+${v}` : `${v}`)}
            />
          </div>

          {/* Advantage / disadvantage */}
          <div>
            <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">
              {t("dice.rollMode")}
            </p>
            <div className="flex rounded-lg border border-border p-0.5">
              {MODES.map((m) => (
                <button
                  key={m.value}
                  title={t(m.hint)}
                  onClick={() => setMode(m.value)}
                  className={cn(
                    "flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
                    mode === m.value
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {t(m.label)}
                </button>
              ))}
            </div>
          </div>

          {/* Formula */}
          <div>
            <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">
              {t("dice.formula")}
            </p>
            <div className="flex gap-2">
              <Input
                value={formula}
                onChange={(e) => adoptFormula(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !inputError) performRoll(formula, mode);
                }}
                placeholder="2d6+3"
                aria-invalid={formula.length > 0 && inputError !== null}
                className="font-mono"
              />
              <Button onClick={() => performRoll(formula, mode)} disabled={!!inputError}>
                {t("dice.roll")}
              </Button>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {formula && inputError ? (
                <span className="text-danger">{inputError}</span>
              ) : (
                t("dice.supports")
              )}
            </p>
            {!inputError && effective && (
              <p className="mt-1 text-xs text-muted-foreground" data-testid="dice-effective">
                {t("dice.rollsAs")} <span className="font-mono">{effective}</span>
              </p>
            )}
            {!inputError && custom && (
              <p className="mt-1 text-xs text-muted-foreground" data-testid="dice-custom">
                {t("dice.customFormula")}
              </p>
            )}
          </div>

          <SavedRolls
            campaignId={campaignId}
            open={open}
            currentFormula={formula}
            currentMode={mode}
            formatError={(f) => {
              const err = formulaProblem(f);
              return err ? diceErrorText(t, err) : null;
            }}
            onRoll={(f, m, label) => {
              adoptFormula(f);
              performRoll(f, m, label);
            }}
          />

          {/* Latest result */}
          {latest && (
            <ResultCard
              key={latest.id}
              entry={latest}
              rolling={latest.animate && settledId !== latest.id}
              onSettled={() => setSettledId(latest.id)}
            />
          )}

          <label className="flex items-start justify-between gap-3 rounded-lg border border-border px-3 py-2">
            <span>
              <span className="block text-sm font-medium">{t("dice.animated")}</span>
              <span className="block text-xs text-muted-foreground">
                {reducedMotion ? t("dice.animatedReducedMotion") : t("dice.animatedHint")}
              </span>
            </span>
            <Switch
              checked={animated}
              onCheckedChange={(v) => void changeAnimated(v)}
              aria-label={t("dice.animated")}
              data-testid="dice-animated"
            />
          </label>

          {/* History */}
          {history.length > 1 && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-medium uppercase text-muted-foreground">
                  {t("dice.history")}
                </p>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setHistory([])}
                  title={t("dice.clearHistory")}
                  aria-label={t("dice.clearHistory")}
                >
                  <Trash2 className="size-3" />
                </Button>
              </div>
              <ul className="space-y-1">
                {history.slice(1).map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-baseline gap-2 rounded-lg bg-muted/40 px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-semibold tabular-nums">{entry.result.total}</span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">
                      {entry.label ? `${entry.label} · ` : ""}
                      {entry.result.formula}
                      {modeLabel(t, entry.result.mode)}
                    </span>
                    {entry.logged && (
                      <Swords
                        className="size-3 shrink-0 text-muted-foreground"
                        aria-label={t("dice.loggedToCombat")}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  format: (value: number) => string;
}) {
  const t = useT();
  return (
    <div>
      <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">{label}</p>
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon-sm"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={fill(t("dice.decrease"), { label })}
        >
          <Minus className="size-3" />
        </Button>
        <span className="flex-1 text-center text-sm font-semibold tabular-nums">
          {format(value)}
        </span>
        <Button
          variant="outline"
          size="icon-sm"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label={fill(t("dice.increase"), { label })}
        >
          <Plus className="size-3" />
        </Button>
      </div>
    </div>
  );
}

function ResultCard({
  entry,
  rolling,
  onSettled,
}: {
  entry: HistoryEntry;
  /** The dice are still tumbling: show the tray, hold the numbers back until they land. */
  rolling: boolean;
  onSettled: () => void;
}) {
  const t = useT();
  const { result } = entry;
  return (
    <div
      className={cn(
        "rounded-xl border p-4",
        !rolling && result.critical === "hit"
          ? "border-primary/50 bg-primary/5"
          : !rolling && result.critical === "miss"
            ? "border-destructive/50 bg-destructive/5"
            : "border-border bg-muted/40",
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <p className="truncate text-xs text-muted-foreground">
          {entry.label ? `${entry.label} · ` : ""}
          {result.formula}
          {modeLabel(t, result.mode)}
        </p>
        {result.critical && !rolling && (
          <span
            className={cn(
              "shrink-0 text-xs font-semibold uppercase",
              result.critical === "hit" ? "text-primary" : "text-danger",
            )}
          >
            {result.critical === "hit" ? t("dice.nat20") : t("dice.nat1")}
          </span>
        )}
      </div>

      {entry.animate && (
        <DiceTray
          result={result}
          onSettled={onSettled}
          label={fill(t("dice.trayLabel"), { formula: result.formula, total: result.total })}
        />
      )}

      <p
        className="font-heading text-4xl font-semibold tabular-nums"
        aria-live="polite"
        data-testid="dice-total"
        data-total={result.total}
      >
        {rolling ? <span className="text-muted-foreground">…</span> : result.total}
      </p>

      <div className={cn("mt-3 flex flex-wrap items-center gap-1", rolling && "invisible")}>
        {result.rolls.map((die, i) => (
          <span
            key={i}
            title={`d${die.sides}${die.dropped ? ` (${t("dice.dropped")})` : ""}`}
            className={cn(
              "inline-flex min-w-7 items-center justify-center rounded-md border px-1.5 py-0.5 text-xs tabular-nums",
              die.dropped
                ? "border-border/50 text-muted-foreground/60 line-through"
                : "border-border bg-background font-medium",
            )}
          >
            {die.value}
          </span>
        ))}
        {result.modifier !== 0 && (
          <span className="text-xs font-medium text-muted-foreground">
            {result.modifier > 0 ? `+${result.modifier}` : result.modifier}
          </span>
        )}
      </div>

      {entry.logged && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Swords className="size-3" /> {t("dice.loggedToCombat")}
        </p>
      )}
    </div>
  );
}
