"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, BookmarkPlus, Check, Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/components/i18n/i18n-provider";
import { api } from "@/lib/client";
import { formulaProblem, type RollMode } from "@/lib/dice";
import type { Translate, TranslationKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { SavedRoll } from "@/db/schema";

const MODE_OPTIONS: { value: RollMode; label: TranslationKey; hint: TranslationKey }[] = [
  { value: "disadvantage", label: "dice.mode.disadvantage", hint: "dice.mode.disadvantageHint" },
  { value: "normal", label: "dice.mode.normal", hint: "dice.mode.normalHint" },
  { value: "advantage", label: "dice.mode.advantage", hint: "dice.mode.advantageHint" },
];

type Draft = { name: string; formula: string; mode: RollMode };

function fill(text: string, params: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => params[key] ?? match);
}

function modeLabel(t: Translate, mode: RollMode): string {
  if (mode === "advantage") return t("dice.suffix.advantage");
  if (mode === "disadvantage") return t("dice.suffix.disadvantage");
  return "";
}

/**
 * The campaign's saved rolls, inside the dice panel. A saved roll is only a
 * name, a formula and a roll mode: clicking one hands those to the panel's
 * ordinary roll path, so it rolls and logs exactly like typing it in.
 */
export function SavedRolls({
  campaignId,
  open,
  currentFormula,
  currentMode,
  formatError,
  onRoll,
}: {
  campaignId: number;
  /** The panel is showing; the list is (re)loaded each time it opens. */
  open: boolean;
  currentFormula: string;
  currentMode: RollMode;
  /** Words a formula problem in the reader's language (null when it parses). */
  formatError: (formula: string) => string | null;
  onRoll: (formula: string, mode: RollMode, label: string) => void;
}) {
  const t = useT();
  const [rolls, setRolls] = useState<SavedRoll[]>([]);
  /** "new" while adding, a roll id while editing that roll, null otherwise. */
  const [editing, setEditing] = useState<"new" | number | null>(null);
  const [draft, setDraft] = useState<Draft>({ name: "", formula: "", mode: "normal" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setRolls(await api.get<SavedRoll[]>(`/api/saved-rolls?campaignId=${campaignId}`));
    } catch {
      // The panel still rolls without its saved list; nothing to tell the DM.
    }
  }, [campaignId]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    api
      .get<SavedRoll[]>(`/api/saved-rolls?campaignId=${campaignId}`)
      .then((rows) => {
        if (!cancelled) setRolls(rows);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, campaignId]);

  function startAdd() {
    setDraft({ name: "", formula: currentFormula, mode: currentMode });
    setEditing("new");
  }

  function startEdit(roll: SavedRoll) {
    setDraft({ name: roll.name, formula: roll.formula, mode: roll.mode });
    setEditing(roll.id);
  }

  const draftError = formatError(draft.formula.trim());

  async function submit() {
    const name = draft.name.trim();
    const formula = draft.formula.trim();
    if (!name) {
      toast.error(t("dice.savedNameRequired"));
      return;
    }
    if (formulaProblem(formula)) return;
    setBusy(true);
    try {
      if (editing === "new") {
        const sortOrder = rolls.reduce((max, r) => Math.max(max, r.sortOrder + 1), 0);
        await api.post("/api/saved-rolls", { campaignId, name, formula, mode: draft.mode, sortOrder });
        toast.success(fill(t("dice.savedCreated"), { name }));
      } else if (typeof editing === "number") {
        await api.patch(`/api/saved-rolls/${editing}`, { name, formula, mode: draft.mode });
      }
      setEditing(null);
      await load();
    } catch {
      toast.error(t("dice.savedSaveFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function remove(roll: SavedRoll) {
    setRolls((prev) => prev.filter((r) => r.id !== roll.id));
    try {
      await api.delete(`/api/saved-rolls/${roll.id}`);
      toast(fill(t("dice.savedDeleted"), { name: roll.name }), {
        action: {
          label: t("bulk.undo"),
          onClick: () => {
            void api
              .post("/api/saved-rolls", {
                campaignId,
                name: roll.name,
                formula: roll.formula,
                mode: roll.mode,
                sortOrder: roll.sortOrder,
              })
              .then(load)
              .catch(() => toast.error(t("dice.savedSaveFailed")));
          },
        },
      });
    } catch {
      toast.error(t("dice.savedSaveFailed"));
      void load();
    }
  }

  /** Swap a roll with its neighbour, then renumber so the order is dense again. */
  async function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= rolls.length) return;
    const next = [...rolls];
    [next[index], next[target]] = [next[target], next[index]];
    const renumbered = next.map((r, i) => ({ ...r, sortOrder: i }));
    setRolls(renumbered);
    const before = new Map(rolls.map((r) => [r.id, r.sortOrder]));
    try {
      await Promise.all(
        renumbered
          .filter((r) => before.get(r.id) !== r.sortOrder)
          .map((r) => api.patch(`/api/saved-rolls/${r.id}`, { sortOrder: r.sortOrder })),
      );
    } catch {
      toast.error(t("dice.savedSaveFailed"));
      void load();
    }
  }

  const form = (
    <div className="space-y-2 rounded-lg border border-border p-2.5" data-testid="saved-roll-form">
      <Input
        value={draft.name}
        onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
        placeholder={t("dice.savedNamePlaceholder")}
        aria-label={t("dice.savedName")}
        maxLength={120}
        autoFocus
        onKeyDown={(e) => {
          if (e.key === "Enter") void submit();
          if (e.key === "Escape") {
            e.stopPropagation();
            setEditing(null);
          }
        }}
      />
      <Input
        value={draft.formula}
        onChange={(e) => setDraft((d) => ({ ...d, formula: e.target.value }))}
        placeholder="1d20+5"
        aria-label={t("dice.formula")}
        aria-invalid={draftError !== null}
        className="font-mono"
        maxLength={200}
        onKeyDown={(e) => {
          if (e.key === "Enter") void submit();
        }}
      />
      {draftError ? <p className="text-xs text-danger">{draftError}</p> : null}
      <div className="flex rounded-lg border border-border p-0.5" role="group" aria-label={t("dice.rollMode")}>
        {MODE_OPTIONS.map((m) => (
          <button
            key={m.value}
            type="button"
            title={t(m.hint)}
            aria-pressed={draft.mode === m.value}
            onClick={() => setDraft((d) => ({ ...d, mode: m.value }))}
            className={cn(
              "flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors",
              draft.mode === m.value
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted",
            )}
          >
            {t(m.label)}
          </button>
        ))}
      </div>
      <div className="flex justify-end gap-1.5">
        <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
          <X className="size-3.5" /> {t("action.cancel")}
        </Button>
        <Button size="sm" onClick={() => void submit()} disabled={busy || draftError !== null || !draft.name.trim()}>
          <Check className="size-3.5" /> {t("action.save")}
        </Button>
      </div>
    </div>
  );

  return (
    <div data-testid="saved-rolls">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-medium uppercase text-muted-foreground">{t("dice.saved")}</p>
        {editing === null ? (
          <Button
            variant="ghost"
            size="xs"
            onClick={startAdd}
            disabled={formulaProblem(currentFormula) !== null}
            title={t("dice.saveCurrentHint")}
          >
            <BookmarkPlus className="size-3.5" /> {t("dice.saveCurrent")}
          </Button>
        ) : null}
      </div>

      {editing === "new" ? form : null}

      {rolls.length === 0 && editing !== "new" ? (
        <p className="text-xs text-muted-foreground">{t("dice.savedEmpty")}</p>
      ) : null}

      <ul className="mt-1.5 space-y-1">
        {rolls.map((roll, index) =>
          editing === roll.id ? (
            <li key={roll.id}>{form}</li>
          ) : (
            <li key={roll.id} className="group flex items-center gap-1 rounded-lg bg-muted/40 pr-1">
              <button
                type="button"
                onClick={() => onRoll(roll.formula, roll.mode, roll.name)}
                title={fill(t("dice.savedRollTitle"), { name: roll.name, formula: roll.formula })}
                className="flex min-w-0 flex-1 items-baseline gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-muted"
              >
                <span className="truncate font-medium">{roll.name}</span>
                <span className="ml-auto shrink-0 font-mono text-muted-foreground">
                  {roll.formula}
                  {modeLabel(t, roll.mode)}
                </span>
              </button>
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => void move(index, -1)}
                disabled={index === 0}
                aria-label={fill(t("dice.savedMoveUp"), { name: roll.name })}
                title={fill(t("dice.savedMoveUp"), { name: roll.name })}
              >
                <ArrowUp className="size-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => void move(index, 1)}
                disabled={index === rolls.length - 1}
                aria-label={fill(t("dice.savedMoveDown"), { name: roll.name })}
                title={fill(t("dice.savedMoveDown"), { name: roll.name })}
              >
                <ArrowDown className="size-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => startEdit(roll)}
                aria-label={fill(t("dice.savedEdit"), { name: roll.name })}
                title={fill(t("dice.savedEdit"), { name: roll.name })}
              >
                <Pencil className="size-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => void remove(roll)}
                aria-label={fill(t("dice.savedDelete"), { name: roll.name })}
                title={fill(t("dice.savedDelete"), { name: roll.name })}
              >
                <Trash2 className="size-3" />
              </Button>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
