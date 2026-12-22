"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Plus, Minus, Users, Skull, Swords, Check, Bookmark, Trash2, Scale } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { api } from "@/lib/client";
import { CHALLENGE_RATINGS, CR_XP } from "@/lib/constants";
import {
  DIFFICULTY_STYLES,
  difficultyKey,
  ratePlan,
  typicalStatsForCr,
  verdictKey,
  type PlanRating,
  type Ruleset,
} from "@/lib/encounter";
import { useT } from "@/components/i18n/i18n-provider";
import type { Translate } from "@/lib/i18n";
import type { EncounterPlan } from "@/db/schema";
import { cn } from "@/lib/utils";

export type BuilderChar = {
  id: number;
  name: string;
  level: number;
  hpMax: number;
  armorClass: number;
};

export type BuilderMonster = {
  id: number;
  name: string;
  cr: string;
  xp: number;
  hpMax: number;
  armorClass: number;
  initiativeMod: number;
  isTemplate: boolean;
};

/** A saved plan reopened in the builder (`?plan=<encounter id>`). */
export type OpenedPlan = { id: number; name: string; plan: EncounterPlan };

/** "N players at level X", for players who aren't campaign characters. */
type ExtraParty = { key: string; count: number; level: number };
/** A monster planned by CR alone, without a stat block. */
type ManualMonster = { key: string; name: string; cr: string; count: number };

const MAX_COUNT = 30;

/** Fill `{name}` placeholders in a translated string. */
function fill(text: string, params: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params ? String(params[key]) : match,
  );
}

function newKey() {
  return crypto.randomUUID();
}

/** Builder state restored from a saved plan, matched back to today's characters and monsters. */
function fromPlan(opened: OpenedPlan | null, party: BuilderChar[], monsters: BuilderMonster[]) {
  if (!opened) {
    return {
      ruleset: "2024" as Ruleset,
      included: new Set(party.map((c) => c.id)),
      extra: [] as ExtraParty[],
      counts: {} as Record<number, number>,
      manual: [] as ManualMonster[],
    };
  }
  const { plan } = opened;
  const charIds = new Set(party.map((c) => c.id));
  const included = new Set<number>();
  const extra: ExtraParty[] = plan.extraParty.map((e) => ({ key: newKey(), ...e }));
  for (const member of plan.party) {
    if (member.characterId !== undefined && charIds.has(member.characterId)) {
      included.add(member.characterId);
    } else {
      // A character who has since left the campaign still counts at the level planned.
      extra.push({ key: newKey(), count: 1, level: member.level });
    }
  }
  const npcIds = new Set(monsters.map((m) => m.id));
  const counts: Record<number, number> = {};
  const manual: ManualMonster[] = [];
  for (const m of plan.monsters) {
    if (m.npcId !== undefined && npcIds.has(m.npcId)) counts[m.npcId] = m.count;
    else manual.push({ key: newKey(), name: m.name, cr: m.cr, count: m.count });
  }
  return { ruleset: plan.ruleset, included, extra, counts, manual };
}

export function EncounterBuilder({
  campaignId,
  party,
  monsters,
  opened = null,
}: {
  campaignId: number;
  party: BuilderChar[];
  monsters: BuilderMonster[];
  opened?: OpenedPlan | null;
}) {
  const router = useRouter();
  const t = useT();
  const [initial] = useState(() => fromPlan(opened, party, monsters));
  const [ruleset, setRuleset] = useState<Ruleset>(initial.ruleset);
  const [included, setIncluded] = useState<Set<number>>(initial.included);
  const [extra, setExtra] = useState<ExtraParty[]>(initial.extra);
  const [counts, setCounts] = useState<Record<number, number>>(initial.counts);
  const [manual, setManual] = useState<ManualMonster[]>(initial.manual);
  // Per-monster name for this fight, keyed by bestiary id. Blank = use the
  // template's own name.
  const [labels, setLabels] = useState<Record<number, string>>({});
  const [search, setSearch] = useState("");
  const [name, setName] = useState(opened?.name ?? "");
  const [starting, setStarting] = useState(false);
  const [groupSame, setGroupSame] = useState(true);

  const q = search.trim().toLowerCase();
  const filtered = q
    ? monsters.filter(
        (m) => m.name.toLowerCase().includes(q) || m.cr.toLowerCase().includes(q),
      )
    : monsters;

  const partyLevels = useMemo(() => {
    const levels = party.filter((c) => included.has(c.id)).map((c) => c.level);
    for (const e of extra) for (let i = 0; i < e.count; i++) levels.push(e.level);
    return levels;
  }, [party, included, extra]);

  const monsterXps = useMemo(() => {
    const xps: number[] = [];
    for (const m of monsters) {
      const n = counts[m.id] ?? 0;
      for (let i = 0; i < n; i++) xps.push(m.xp);
    }
    for (const m of manual) {
      for (let i = 0; i < m.count; i++) xps.push(CR_XP[m.cr] ?? 0);
    }
    return xps;
  }, [counts, monsters, manual]);

  const rating = ratePlan(ruleset, monsterXps, partyLevels);
  const monsterTotal = monsterXps.length;
  const rate = (xps: number[]) => ratePlan(ruleset, xps, partyLevels).difficulty;

  function setCount(id: number, next: number) {
    setCounts((c) => {
      const n = Math.max(0, Math.min(MAX_COUNT, next));
      const copy = { ...c };
      if (n === 0) delete copy[id];
      else copy[id] = n;
      return copy;
    });
  }

  function toggleChar(id: number) {
    setIncluded((s) => {
      const copy = new Set(s);
      if (copy.has(id)) copy.delete(id);
      else copy.add(id);
      return copy;
    });
  }

  function patchExtra(key: string, patch: Partial<ExtraParty>) {
    setExtra((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function patchManual(key: string, patch: Partial<ManualMonster>) {
    setManual((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  /** What's saved with the encounter: a snapshot that reads correctly on its own. */
  function buildPlan(): EncounterPlan {
    return {
      ruleset,
      party: party
        .filter((c) => included.has(c.id))
        .map((c) => ({ characterId: c.id, name: c.name, level: c.level })),
      extraParty: extra.map(({ count, level }) => ({ count, level })),
      monsters: [
        ...monsters
          .filter((m) => (counts[m.id] ?? 0) > 0)
          .map((m) => ({
            npcId: m.id,
            name: labels[m.id]?.trim() || m.name,
            cr: m.cr,
            xp: m.xp,
            count: counts[m.id],
          })),
        ...manual.map((m) => ({
          name: m.name.trim() || fill(t("builder.manualDefaultName"), { cr: m.cr }),
          cr: m.cr,
          xp: CR_XP[m.cr] ?? 0,
          count: m.count,
        })),
      ],
      difficulty: rating.difficulty,
      totalXp: rating.totalXp,
    };
  }

  /**
   * Create the encounter and its combatants, with the plan they came from.
   * `saveForLater` files it in the saved-encounter library instead of starting
   * it. Saving a reopened plan replaces the saved copy it was opened from.
   */
  async function start(saveForLater = false) {
    const hasCombatants = monsterTotal > 0 || included.size > 0;
    if (!hasCombatants && !(saveForLater && extra.length > 0)) {
      toast.error(t("builder.needCombatant"));
      return;
    }
    const encounterName = name.trim() || t("builder.defaultName");
    setStarting(true);
    try {
      const encounter = await api.post<{ id: number }>("/api/encounters", {
        campaignId,
        name: encounterName,
        plan: buildPlan(),
        ...(saveForLater ? { isTemplate: true, status: "completed" } : {}),
      });

      type PartPayload = {
        encounterId: number;
        entityId: number | null;
        entityType: "character" | "npc";
        name: string;
        hpMax: number;
        hpCurrent: number;
        armorClass: number;
        initiativeMod: number;
        turnOrder: number;
        groupId?: string | null;
        groupLabel?: string | null;
        xp?: number;
      };
      const payloads: PartPayload[] = [];

      for (const c of party.filter((p) => included.has(p.id))) {
        payloads.push({
          encounterId: encounter.id,
          entityId: c.id,
          entityType: "character",
          name: c.name,
          hpMax: c.hpMax,
          hpCurrent: c.hpMax,
          armorClass: c.armorClass,
          initiativeMod: 0,
          turnOrder: payloads.length,
        });
      }
      const addGroup = (
        base: string,
        n: number,
        stats: { entityId: number | null; hp: number; ac: number; init: number; xp: number },
      ) => {
        const groupId = groupSame && n > 1 ? crypto.randomUUID() : null;
        for (let i = 0; i < n; i++) {
          payloads.push({
            encounterId: encounter.id,
            entityId: stats.entityId,
            entityType: "npc",
            name: n > 1 ? `${base} ${i + 1}` : base,
            hpMax: stats.hp,
            hpCurrent: stats.hp,
            armorClass: stats.ac,
            initiativeMod: stats.init,
            turnOrder: payloads.length,
            groupId,
            groupLabel: groupId ? base : null,
            xp: stats.xp,
          });
        }
      };
      for (const m of monsters) {
        const n = counts[m.id] ?? 0;
        if (n === 0) continue;
        addGroup(labels[m.id]?.trim() || m.name, n, {
          entityId: m.id,
          hp: m.hpMax,
          ac: m.armorClass,
          init: m.initiativeMod,
          xp: m.xp,
        });
      }
      // CR-only monsters get the DMG's typical numbers for their CR, to edit in the tracker.
      for (const m of manual) {
        const typical = typicalStatsForCr(m.cr);
        addGroup(m.name.trim() || fill(t("builder.manualDefaultName"), { cr: m.cr }), m.count, {
          entityId: null,
          hp: typical.hp,
          ac: typical.ac,
          init: 0,
          xp: CR_XP[m.cr] ?? 0,
        });
      }

      if (payloads.length > 0) await api.post("/api/participants", payloads);
      if (saveForLater) {
        if (opened) {
          await api.delete(`/api/encounters/${opened.id}`).catch(() => {});
        }
        toast.success(fill(t("builder.saved"), { name: encounterName }));
        setStarting(false);
        if (opened) router.replace(`/campaign/${campaignId}/combat/builder?plan=${encounter.id}`);
        router.refresh();
        return;
      }
      toast.success(fill(t("builder.started"), { name: encounterName, count: payloads.length }));
      router.push(`/campaign/${campaignId}/combat`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("builder.startFailed"));
      setStarting(false);
    }
  }

  if (party.length === 0 && monsters.length === 0 && extra.length === 0 && manual.length === 0) {
    return (
      <div className="space-y-4">
        <EmptyState
          icon={Swords}
          title={t("builder.emptyTitle")}
          description={t("builder.emptyBody")}
        />
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            variant="outline"
            onClick={() => setExtra([{ key: newKey(), count: 4, level: 1 }])}
          >
            <Users className="size-4" /> {t("builder.addPlayers")}
          </Button>
          <Button
            variant="outline"
            onClick={() => setManual([{ key: newKey(), name: "", cr: "1", count: 1 }])}
          >
            <Skull className="size-4" /> {t("builder.addByCr")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {opened && (
        <p className="rounded-lg border border-primary/40 bg-primary/5 px-3 py-2 text-sm" data-testid="plan-opened">
          {fill(t("builder.openedPlan"), { name: opened.name })}
        </p>
      )}

      {/* Difficulty meter */}
      <DifficultyMeter
        rating={rating}
        monsterTotal={monsterTotal}
        partySize={partyLevels.length}
        ruleset={ruleset}
        onRulesetChange={setRuleset}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Party */}
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 flex items-center gap-2 font-heading font-semibold">
            <Users className="size-4 text-primary" /> {t("builder.party")}
            <span className="text-sm font-normal text-muted-foreground">
              ({fill(t("builder.partyCount"), { count: partyLevels.length })})
            </span>
          </h2>
          {party.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("builder.noCharacters")}</p>
          ) : (
            <div className="space-y-1">
              {party.map((c) => (
                <label
                  key={c.id}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-accent"
                >
                  <span className="flex items-center gap-2 text-sm">
                    <Checkbox checked={included.has(c.id)} onCheckedChange={() => toggleChar(c.id)} />
                    {c.name}
                  </span>
                  <Badge variant="secondary">{fill(t("builder.level"), { level: c.level })}</Badge>
                </label>
              ))}
            </div>
          )}

          {/* Players who aren't campaign characters */}
          <div className="mt-3 space-y-2 border-t border-border pt-3" data-testid="extra-party">
            {extra.map((row) => (
              <div key={row.key} className="flex items-center gap-2 text-sm">
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={row.count}
                  onChange={(e) =>
                    patchExtra(row.key, { count: clampInt(e.target.value, 1, 20) })
                  }
                  className="h-8 w-16"
                  aria-label={t("builder.playersCount")}
                />
                <span className="text-muted-foreground">{t("builder.playersAtLevel")}</span>
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={row.level}
                  onChange={(e) =>
                    patchExtra(row.key, { level: clampInt(e.target.value, 1, 20) })
                  }
                  className="h-8 w-16"
                  aria-label={t("builder.playersLevel")}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="ml-auto size-7"
                  onClick={() => setExtra((rows) => rows.filter((r) => r.key !== row.key))}
                  aria-label={t("builder.removeRow")}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setExtra((rows) => [...rows, { key: newKey(), count: 1, level: 1 }])}
            >
              <Plus className="size-3.5" /> {t("builder.addPlayers")}
            </Button>
          </div>
        </section>

        {/* Monsters */}
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 flex items-center gap-2 font-heading font-semibold">
            <Skull className="size-4 text-primary" /> {t("builder.monsters")}
            {monsterTotal > 0 ? (
              <span className="text-sm font-normal text-muted-foreground">
                ({fill(t("builder.monstersAdded"), { count: monsterTotal })})
              </span>
            ) : null}
          </h2>
          {monsters.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("builder.noMonsters")}</p>
          ) : (
            <>
              <div className="relative mb-2">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("builder.searchMonsters")}
                  className="pl-8"
                />
              </div>
              <div className="max-h-80 space-y-1 overflow-y-auto pr-1">
                {filtered.map((m) => {
                  const n = counts[m.id] ?? 0;
                  // What one more of these would do to the fight, and whether a
                  // single one on its own is a sensible challenge for this party.
                  const withOne =
                    partyLevels.length > 0 && m.xp > 0 ? rate([...monsterXps, m.xp]) : null;
                  const solo = partyLevels.length > 0 && m.xp > 0 ? rate([m.xp]) : null;
                  const fits = solo === "Medium" || solo === "Hard";
                  return (
                    <div
                      key={m.id}
                      className={cn(
                        "rounded-lg border px-2.5 py-1.5 text-sm",
                        n > 0 ? "border-primary/40 bg-primary/5" : "border-border",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0">
                          <span className="font-medium">{m.name}</span>
                          <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                            <span>
                              {m.cr ? `CR ${m.cr} · ` : ""}
                              {m.xp.toLocaleString()} XP
                            </span>
                            {withOne ? (
                              <span
                                className={DIFFICULTY_STYLES[withOne]}
                                title={t("encounter.addOneHint")}
                              >
                                +1 → {t(difficultyKey(withOne))}
                              </span>
                            ) : null}
                            {fits ? (
                              <span
                                className="inline-flex items-center gap-0.5 text-primary"
                                title={t("encounter.fitsHint")}
                              >
                                <Check className="size-3" /> {t("encounter.fits")}
                              </span>
                            ) : null}
                          </span>
                        </span>
                        <Stepper
                          value={n}
                          onChange={(v) => setCount(m.id, v)}
                          decreaseLabel={fill(t("builder.removeOne"), { name: m.name })}
                          increaseLabel={fill(t("builder.addOne"), { name: m.name })}
                        />
                      </div>
                      {n > 0 ? (
                        <Input
                          value={labels[m.id] ?? ""}
                          onChange={(e) =>
                            setLabels((l) => ({ ...l, [m.id]: e.target.value }))
                          }
                          placeholder={fill(t("builder.fightNamePlaceholder"), { name: m.name })}
                          maxLength={100}
                          aria-label={fill(t("builder.fightNameLabel"), { name: m.name })}
                          className="mt-1.5 h-7 text-xs"
                        />
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Monsters planned by CR alone */}
          <div className="mt-3 space-y-2 border-t border-border pt-3" data-testid="manual-monsters">
            {manual.map((row) => (
              <div key={row.key} className="flex flex-wrap items-center gap-2 text-sm">
                <Input
                  value={row.name}
                  onChange={(e) => patchManual(row.key, { name: e.target.value.slice(0, 100) })}
                  placeholder={fill(t("builder.manualDefaultName"), { cr: row.cr })}
                  aria-label={t("builder.manualName")}
                  className="h-8 min-w-32 flex-1"
                />
                <Select value={row.cr} onValueChange={(cr) => patchManual(row.key, { cr })}>
                  <SelectTrigger className="h-8 w-24" aria-label={t("builder.manualCr")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CHALLENGE_RATINGS.map((cr) => (
                      <SelectItem key={cr} value={cr}>
                        CR {cr}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Stepper
                  value={row.count}
                  min={1}
                  onChange={(v) => patchManual(row.key, { count: v })}
                  decreaseLabel={t("builder.manualFewer")}
                  increaseLabel={t("builder.manualMore")}
                />
                <span className="w-20 text-right text-xs tabular-nums text-muted-foreground">
                  {((CR_XP[row.cr] ?? 0) * row.count).toLocaleString()} XP
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  onClick={() => setManual((rows) => rows.filter((r) => r.key !== row.key))}
                  aria-label={t("builder.removeRow")}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setManual((rows) => [...rows, { key: newKey(), name: "", cr: "1", count: 1 }])
              }
              title={t("builder.addByCrHint")}
            >
              <Plus className="size-3.5" /> {t("builder.addByCr")}
            </Button>
          </div>
        </section>
      </div>

      {/* Start bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("builder.namePlaceholder")}
            className="sm:max-w-xs"
          />
          <label className="flex items-center gap-2 text-sm" title={t("builder.groupMonstersHint")}>
            <Checkbox checked={groupSame} onCheckedChange={(v) => setGroupSame(v === true)} />
            {t("builder.groupMonsters")}
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => start(true)}
            disabled={starting}
            title={t("builder.saveHint")}
          >
            <Bookmark className="size-4" /> {opened ? t("builder.saveChanges") : t("builder.save")}
          </Button>
          <Button onClick={() => start()} disabled={starting}>
            <Swords className="size-4" />
            {starting ? t("builder.starting") : t("builder.start")}
          </Button>
        </div>
      </div>
    </div>
  );
}

function clampInt(raw: string, min: number, max: number): number {
  const n = Math.round(Number(raw));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : min;
}

function Stepper({
  value,
  min = 0,
  onChange,
  decreaseLabel,
  increaseLabel,
}: {
  value: number;
  min?: number;
  onChange: (value: number) => void;
  decreaseLabel: string;
  increaseLabel: string;
}) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      <Button
        size="icon"
        variant="outline"
        className="size-7"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={decreaseLabel}
      >
        <Minus className="size-3.5" />
      </Button>
      <span className="w-5 text-center tabular-nums">{value}</span>
      <Button
        size="icon"
        variant="outline"
        className="size-7"
        onClick={() => onChange(Math.min(MAX_COUNT, value + 1))}
        disabled={value >= MAX_COUNT}
        aria-label={increaseLabel}
      >
        <Plus className="size-3.5" />
      </Button>
    </span>
  );
}

/** Band labels for the meter: the 2024 budget columns carry the book's own names too. */
function bandCaption(t: Translate, ruleset: Ruleset, band: string): string | null {
  if (ruleset !== "2024") return null;
  if (band === "Easy") return t("encounter.budget.low");
  if (band === "Medium") return t("encounter.budget.moderate");
  if (band === "Hard") return t("encounter.budget.high");
  return null;
}

function DifficultyMeter({
  rating,
  monsterTotal,
  partySize,
  ruleset,
  onRulesetChange,
}: {
  rating: PlanRating;
  monsterTotal: number;
  partySize: number;
  ruleset: Ruleset;
  onRulesetChange: (ruleset: Ruleset) => void;
}) {
  const t = useT();
  const rated = partySize > 0 && monsterTotal > 0;
  // 2024 lists budgets (the most a band may spend), so "Deadly" is anything past High.
  const columns =
    ruleset === "2024" ? [...rating.bands, { band: "Deadly" as const, xp: null }] : rating.bands;

  return (
    <div className="rounded-xl border border-border bg-card p-4" data-testid="difficulty-meter">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase text-muted-foreground">{t("encounter.difficulty")}</p>
          <p
            className={cn("font-heading text-3xl font-semibold", DIFFICULTY_STYLES[rating.difficulty])}
            data-testid="difficulty-band"
            data-band={rated ? rating.difficulty : ""}
          >
            {partySize === 0
              ? t("encounter.addParty")
              : monsterTotal === 0
                ? "-"
                : t(difficultyKey(rating.difficulty))}
          </p>
          {rated && (
            <p className="mt-1 text-sm text-muted-foreground" data-testid="difficulty-verdict">
              {t(verdictKey(rating.difficulty))}
            </p>
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5">
            <Scale className="size-3.5 text-muted-foreground" />
            <Select value={ruleset} onValueChange={(v) => onRulesetChange(v as Ruleset)}>
              <SelectTrigger className="h-8 w-48" aria-label={t("encounter.ruleset")} data-testid="ruleset">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="2024">{t("encounter.ruleset2024")}</SelectItem>
                <SelectItem value="2014">{t("encounter.ruleset2014")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <p className="text-sm text-muted-foreground" data-testid="difficulty-xp">
            {ruleset === "2024" ? t("encounter.totalXp") : t("encounter.adjustedXp")}:{" "}
            <span className="font-medium text-foreground tabular-nums">
              {rating.comparedXp.toLocaleString()}
            </span>{" "}
            {rating.multiplier !== 1
              ? `(${rating.totalXp.toLocaleString()} × ${rating.multiplier})`
              : null}
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {columns.map((col) => {
          const active = rated && rating.difficulty === col.band;
          const caption = bandCaption(t, ruleset, col.band);
          return (
            <div
              key={col.band}
              className={cn(
                "rounded-lg border px-2 py-1.5 text-center",
                active ? "border-primary bg-primary/10" : "border-border bg-muted/30",
              )}
              data-testid={`band-${col.band}`}
              data-xp={col.xp ?? ""}
            >
              <p className={cn("text-xs font-medium", active ? DIFFICULTY_STYLES[col.band] : "text-muted-foreground")}>
                {t(difficultyKey(col.band))}
              </p>
              <p className="text-sm tabular-nums">
                {col.xp === null
                  ? fill(t("encounter.overBudget"), {
                      xp: (rating.bands[rating.bands.length - 1]?.xp ?? 0).toLocaleString(),
                    })
                  : ruleset === "2024"
                    ? `≤ ${col.xp.toLocaleString()}`
                    : col.xp.toLocaleString()}
              </p>
              {caption && <p className="text-[10px] text-muted-foreground">{caption}</p>}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {ruleset === "2024" ? t("encounter.budgetHint2024") : t("encounter.thresholdsHint")}
      </p>
    </div>
  );
}
