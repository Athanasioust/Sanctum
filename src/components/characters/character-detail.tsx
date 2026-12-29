"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useTransition } from "react";
import { Pencil, Heart, Shield, Gauge, Zap, Eye, Award, Sparkles, Moon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HpBar } from "@/components/shared/hp-bar";
import { EntityActions } from "@/components/shared/entity-actions";
import { SpellsTab } from "@/components/characters/spells-tab";
import { InventoryTab } from "@/components/characters/inventory-tab";
import { ExportSheetButton } from "@/components/characters/export-sheet-button";
import { LevelUpDialog } from "@/components/characters/level-up-dialog";
import { WeaponMasterySection } from "@/components/characters/weapon-mastery-section";
import { ResourcesTracker } from "@/components/characters/resources-tracker";
import { PortraitUpload } from "@/components/shared/portrait-upload";
import { rollDice } from "@/components/dice/dice-roller";
import { RollableStat } from "@/components/dice/rollable-stat";
import { ABILITIES, SKILLS, EXHAUSTION_EFFECTS, hitDieForClass } from "@/lib/constants";
import { checkFormula } from "@/lib/dice";
import { abilityModifier, formatModifier } from "@/lib/dnd";
import { api } from "@/lib/client";
import type { AbilityKey } from "@/lib/constants";
import type { Character, CharacterResource, MagicItem, SpellSlot } from "@/db/schema";
import type { Currency } from "@/db/schema";
import { useT } from "@/components/i18n/i18n-provider";
import { term } from "@/lib/i18n/terms";

export function CharacterDetail({
  character,
  campaignId,
  resources = [],
}: {
  character: Character;
  campaignId: number;
  /** Limited-use abilities (Second Wind, Channel Divinity…). */
  resources?: CharacterResource[];
}) {
  const t = useT();
  const prof = character.proficiencyBonus;
  const scores: Record<AbilityKey, number> = {
    str: character.str,
    dex: character.dex,
    con: character.con,
    int: character.int,
    wis: character.wis,
    cha: character.cha,
  };

  const classLine = [
    character.race,
    character.class && `${character.class}${character.subclass ? ` (${character.subclass})` : ""}`,
    character.background,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div>
      {/* Header */}
      <div data-tour="character-sheet" className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-4">
          <PortraitUpload
            name={character.name}
            url={character.portraitUrl}
            endpoint={`/api/characters/${character.id}`}
            size="lg"
          />
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-heading text-3xl font-semibold tracking-tight">{character.name}</h1>
              <Badge variant="secondary">{t("spells.levelN", { level: character.level })}</Badge>
            </div>
            <p className="mt-1 text-muted-foreground">{classLine || t("char.adventurer")}</p>
            {character.alignment ? (
              <p className="text-sm text-muted-foreground">{term(t, "alignment", character.alignment)}</p>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <LevelUpDialog character={character} />
          <ExportSheetButton characterId={character.id} />
          <Button asChild variant="outline">
            <Link href={`/campaign/${campaignId}/characters/${character.id}/edit`}>
              <Pencil className="size-4" /> {t("action.edit")}
            </Link>
          </Button>
          <EntityActions
            deleteEndpoint={`/api/characters/${character.id}`}
            kind="character"
            redirectTo={`/campaign/${campaignId}/characters`}
          />
        </div>
      </div>

      {/* Conditions banner */}
      {(character.conditions.length > 0 || character.exhaustionLevel > 0) && (
        <div className="mb-6 flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5">
          <span className="text-sm font-medium text-amber-300">{t("char.conditions")}</span>
          {character.conditions.map((c) => (
            <Badge key={c} className="bg-amber-500/20 text-amber-200">{c}</Badge>
          ))}
          {character.exhaustionLevel > 0 ? (
            <Badge className="bg-destructive/20 text-red-200">
              {t("char.exhaustionEffect", { level: character.exhaustionLevel, effect: EXHAUSTION_EFFECTS[character.exhaustionLevel] })}
            </Badge>
          ) : null}
        </div>
      )}

      <Tabs defaultValue="overview">
        <TabsList className="mb-4 flex w-full flex-wrap justify-start gap-1 h-auto">
          <TabsTrigger value="overview">{t("char.tab.overview")}</TabsTrigger>
          <TabsTrigger value="abilities">{t("char.tab.abilities")}</TabsTrigger>
          <TabsTrigger value="spells">{t("char.tab.spells")}</TabsTrigger>
          <TabsTrigger value="inventory">{t("char.tab.inventory")}</TabsTrigger>
          <TabsTrigger value="magic-items">{t("nav.magicItems")}</TabsTrigger>
          <TabsTrigger value="characteristics">{t("char.tab.characteristics")}</TabsTrigger>
          <TabsTrigger value="background">{t("char.background")}</TabsTrigger>
          <TabsTrigger value="features">{t("char.tab.features")}</TabsTrigger>
          <TabsTrigger value="notes">{t("common.notes")}</TabsTrigger>
        </TabsList>

        {/* Overview */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <StatTile icon={Shield} label={t("char.armorClass")} value={character.armorClass} />
            <StatTile icon={Gauge} label={t("char.speed")} value={`${character.speed} ft`} />
            <StatTile icon={Zap} label={t("player.initiative")} value={character.initiative} />
            <StatTile icon={Zap} label={t("char.initiativeBonus")} value={formatModifier(character.initiativeBonus)} />
            <StatTile icon={Eye} label={t("char.passivePerception")} value={character.passivePerception} />
            {character.darkvision > 0 ? (
              <StatTile icon={Moon} label={t("char.darkvision")} value={`${character.darkvision} ft`} />
            ) : null}
            <StatTile icon={Award} label={t("char.proficiency")} value={formatModifier(prof)} />
            <StatTile icon={Heart} label={t("char.experience")} value={character.experiencePoints} />
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <HpBar current={character.hpCurrent} max={character.hpMax} temp={character.hpTemp} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <DefenseList title={t("char.resistances")} items={character.resistances.map((d) => term(t, "damage", d))} tone="text-blue-300" />
            <DefenseList title={t("char.immunities")} items={character.immunities.map((d) => term(t, "damage", d))} tone="text-green-300" />
            <DefenseList title={t("char.vulnerabilities")} items={character.vulnerabilities.map((d) => term(t, "damage", d))} tone="text-red-300" />
          </div>

          <ChipSection title={t("char.languages")} items={character.languages.map((l) => term(t, "language", l))} />

          {/* Currency */}
          <CurrencyTracker characterId={character.id} initial={character.currency as Currency} />

          {/* Hit Dice & Rests */}
          <HitDiceTracker
            characterId={character.id}
            level={character.level}
            total={character.hitDiceTotal}
            used={character.hitDiceUsed}
            hp={character.hpCurrent}
            exhaustion={character.exhaustionLevel}
            hpMax={character.hpMax}
            conMod={abilityModifier(character.con)}
            hitDie={hitDieForClass(character.class)}
            resources={resources}
          />

          <ResourcesTracker characterId={character.id} resources={resources} />
        </TabsContent>

        {/* Abilities */}
        <TabsContent value="abilities" className="space-y-6">
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {ABILITIES.map((a) => {
              const score = scores[a.key];
              const mod = abilityModifier(score);
              return (
                <button
                  key={a.key}
                  type="button"
                  onClick={() =>
                    rollDice({
                      formula: checkFormula(mod),
                      label: t("char.abilityCheck", { ability: term(t, "ability", a.key) }),
                      actorName: character.name,
                    })
                  }
                  title={t("char.rollCheck", { ability: term(t, "ability", a.key) })}
                  className="rounded-xl border border-border bg-card p-3 text-center transition-colors hover:border-primary/50 hover:bg-primary/5"
                >
                  <p className="text-xs font-semibold uppercase text-muted-foreground">{a.short}</p>
                  <p className="text-2xl font-semibold tabular-nums">{score}</p>
                  <p className="text-sm font-medium text-primary">{formatModifier(mod)}</p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-border bg-card p-4">
              <h3 className="mb-3 font-medium">{t("char.savingThrows")}</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {ABILITIES.map((a) => {
                  const proficient = character.savingThrowProficiencies.includes(a.key);
                  const bonus = abilityModifier(scores[a.key]) + (proficient ? prof : 0);
                  return (
                    <RollableStat
                      key={a.key}
                      label={term(t, "ability", a.key)}
                      bonus={bonus}
                      proficient={proficient}
                      rollLabel={t("char.abilitySave", { ability: term(t, "ability", a.key) })}
                      actorName={character.name}
                      className="odd:bg-muted/40"
                    />
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <h3 className="mb-3 font-medium">{t("char.skills")}</h3>
              <div className="grid grid-cols-1 gap-1">
                {SKILLS.map((s) => {
                  const proficient = character.skillProficiencies.includes(s.key);
                  const bonus = abilityModifier(scores[s.ability]) + (proficient ? prof : 0);
                  return (
                    <RollableStat
                      key={s.key}
                      label={term(t, "skill", s.key)}
                      ability={s.ability}
                      bonus={bonus}
                      proficient={proficient}
                      rollLabel={t("char.abilityCheck", { ability: term(t, "skill", s.key) })}
                      actorName={character.name}
                      className="odd:bg-muted/40"
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="spells">
          <SpellsTab ownerId={character.id} ownerType="character" campaignId={campaignId} />
        </TabsContent>

        <TabsContent value="inventory">
          <InventoryTab ownerId={character.id} ownerType="character" />
        </TabsContent>

        <TabsContent value="magic-items">
          <CharacterMagicItemsTab characterId={character.id} campaignId={campaignId} />
        </TabsContent>

        {/* Characteristics */}
        <TabsContent value="characteristics" className="space-y-4">
          <TextBlock title={t("char.personalityTraits")} text={character.personalityTraits} />
          <TextBlock title={t("char.ideals")} text={character.ideals} />
          <TextBlock title={t("char.bonds")} text={character.bonds} />
          <TextBlock title={t("char.flaws")} text={character.flaws} />
        </TabsContent>

        {/* Background */}
        <TabsContent value="background" className="space-y-4">
          <TextBlock title={t("char.background")} text={character.background} />
          <TextBlock title={t("char.backstory")} text={character.backstory} />
        </TabsContent>

        {/* Features & feats */}
        <TabsContent value="features" className="space-y-6">
          <WeaponMasterySection character={character} />
          <EntryList title={t("char.featuresTraits")} entries={character.featuresAndTraits} empty={t("char.noFeatures")} />
          <EntryList title={t("char.feats")} entries={character.feats} empty={t("char.noFeats")} />
          {character.multiclassInfo.length > 0 ? (
            <div>
              <h3 className="mb-2 font-medium">{t("char.multiclassing")}</h3>
              <div className="flex flex-wrap gap-2">
                {character.multiclassInfo.map((m, i) => (
                  <Badge key={i} variant="secondary">
                    {m.className}{m.subclass ? ` (${m.subclass})` : ""} {m.level}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="notes">
          {character.notes ? (
            <div className="whitespace-pre-wrap rounded-xl border border-border bg-card p-4 text-sm">
              {character.notes}
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">{t("char.noNotes")}</p>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function StatTile({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </div>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function DefenseList({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  const t = useT();
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h3 className="mb-2 text-sm font-medium">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("common.none")}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {items.map((i) => (
            <span key={i} className={`rounded-full border border-border bg-muted px-2 py-0.5 text-xs ${tone}`}>{i}</span>
          ))}
        </div>
      )}
    </div>
  );
}

function ChipSection({ title, items }: { title: string; items: string[] }) {
  const t = useT();
  return (
    <div>
      <h3 className="mb-2 text-sm font-medium">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("common.none")}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {items.map((i) => (
            <Badge key={i} variant="secondary">{i}</Badge>
          ))}
        </div>
      )}
    </div>
  );
}

function TextBlock({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h3 className="mb-1 text-sm font-medium">{title}</h3>
      {text ? (
        <p className="whitespace-pre-wrap text-sm text-muted-foreground">{text}</p>
      ) : (
        <p className="text-sm text-muted-foreground/60">-</p>
      )}
    </div>
  );
}

function EntryList({ title, entries, empty }: { title: string; entries: { name: string; description: string }[]; empty: string }) {
  return (
    <div>
      <h3 className="mb-2 font-medium">{title}</h3>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="space-y-2">
          {entries.map((e, i) => (
            <div key={i} className="rounded-lg border border-border bg-card p-3">
              <p className="font-medium">{e.name}</p>
              {e.description ? (
                <p className="mt-0.5 whitespace-pre-wrap text-sm text-muted-foreground">{e.description}</p>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Currency tracker ─────────────────────────────────────────────────────── */

const COINS = [
  { key: "pp" as const, label: "PP", color: "text-purple-300" },
  { key: "gp" as const, label: "GP", color: "text-amber-300" },
  { key: "ep" as const, label: "EP", color: "text-blue-300" },
  { key: "sp" as const, label: "SP", color: "text-slate-300" },
  { key: "cp" as const, label: "CP", color: "text-orange-300" },
];

function CurrencyTracker({ characterId, initial }: { characterId: number; initial: Currency | null }) {
  const t = useT();
  const defaultCurrency: Currency = { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 };
  const [currency, setCurrency] = useState<Currency>(
    // A row written by an older build can hold the encoded string rather than
    // an object, which would render every coin box blank.
    initial && typeof initial === "object" ? initial : defaultCurrency,
  );
  const [editing, setEditing] = useState<Record<string, string>>({});

  async function save(updated: Currency) {
    setCurrency(updated);
    try {
      await api.patch(`/api/characters/${characterId}`, { currency: updated });
    } catch {
      toast.error(t("char.currencyFailed"));
    }
  }

  function startEdit(key: keyof Currency) {
    setEditing((prev) => ({ ...prev, [key]: String(currency[key]) }));
  }

  function commitEdit(key: keyof Currency) {
    const raw = editing[key];
    if (raw === undefined) return;
    const val = Math.max(0, parseInt(raw, 10) || 0);
    const updated = { ...currency, [key]: val };
    setEditing((prev) => { const n = { ...prev }; delete n[key]; return n; });
    save(updated);
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h3 className="mb-3 font-medium">{t("char.currency")}</h3>
      <div className="grid grid-cols-5 gap-2">
        {COINS.map(({ key, label, color }) => (
          <div key={key} className="flex flex-col items-center gap-1">
            <span className={`text-xs font-bold ${color}`}>{label}</span>
            {key in editing ? (
              <input
                autoFocus
                type="number"
                min={0}
                value={editing[key]}
                onChange={(e) => setEditing((prev) => ({ ...prev, [key]: e.target.value }))}
                onBlur={() => commitEdit(key)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Tab") commitEdit(key); }}
                className="w-full rounded border border-primary bg-background px-1 py-1.5 text-center text-sm font-semibold tabular-nums outline-none"
              />
            ) : (
              <button
                onClick={() => startEdit(key)}
                className="w-full rounded border border-border bg-muted/40 px-1 py-1.5 text-center text-sm font-semibold tabular-nums hover:border-primary/50 hover:bg-muted"
              >
                {currency[key]}
              </button>
            )}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground text-center">{t("char.currencyHint")}</p>
    </div>
  );
}

/* ── Hit dice & rests ─────────────────────────────────────────────────────── */

function HitDiceTracker({
  characterId,
  level,
  total: totalProp,
  used,
  hp,
  exhaustion,
  hpMax,
  conMod,
  hitDie,
  resources,
}: {
  characterId: number;
  level: number;
  total: number;
  used: number;
  hp: number;
  exhaustion: number;
  hpMax: number;
  conMod: number;
  hitDie: number;
  resources: CharacterResource[];
}) {
  const t = useT();
  const router = useRouter();
  // Every value shown here comes from the server-fetched character, so a rest
  // can't leave the tracker and the header showing different HP. `saving`
  // covers the window between the PATCH and the refreshed props arriving.
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;
  const total = totalProp > 0 ? totalProp : level;
  const available = Math.max(0, total - used);

  async function spendHitDie() {
    if (available <= 0) { toast.error(t("char.noHitDice")); return; }
    const roll = Math.floor(Math.random() * hitDie) + 1;
    const healed = Math.max(1, roll + conMod);
    const newHp = Math.min(hpMax, hp + healed);
    setSaving(true);
    try {
      await api.patch(`/api/characters/${characterId}`, { hitDiceUsed: used + 1, hpCurrent: newHp });
      toast.success(t("char.spentHitDie", { die: hitDie, roll, con: conMod, healed }));
      startRefresh(() => router.refresh());
    } catch {
      toast.error(t("npc.saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  /** Give back the spent uses of every resource whose recharge is in `kinds`. */
  async function restoreResources(kinds: CharacterResource["recharge"][]) {
    const spent = resources.filter((r) => r.used > 0 && kinds.includes(r.recharge));
    await Promise.all(
      spent.map((r) => api.patch(`/api/character-resources/${r.id}`, { used: 0 })),
    );
    return spent.length;
  }

  /**
   * A short rest restores short-rest abilities. Hit dice are spent separately
   * (as many as the player wants) with the button beside it.
   */
  async function shortRest() {
    setSaving(true);
    try {
      const restored = await restoreResources(["short"]);
      toast.success(
        restored > 0
          ? t.n("char.shortRestDone", restored)
          : t("char.shortRestNothing"),
      );
      startRefresh(() => router.refresh());
    } catch {
      toast.error(t("npc.saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function longRest() {
    // Recover HP to full, every hit die, one level of exhaustion, clear temp HP
    // / death saves, and reset all spell slots. RAW 5e only gives back half your
    // hit dice; we refund them all by request — at low levels the halved refund
    // reads as "one die per rest".
    const newUsed = 0;
    const nextExhaustion = Math.max(0, exhaustion - 1);
    setSaving(true);
    try {
      await api.patch(`/api/characters/${characterId}`, {
        hitDiceUsed: newUsed,
        hpCurrent: hpMax,
        hpTemp: 0,
        exhaustionLevel: nextExhaustion,
        deathSaveSuccesses: 0,
        deathSaveFailures: 0,
      });
      const slots = await api.get<SpellSlot[]>(
        `/api/spell-slots?ownerId=${characterId}&ownerType=character`,
      );
      await Promise.all(
        slots
          .filter((s) => s.used > 0)
          .map((s) => api.patch(`/api/spell-slots/${s.id}`, { used: 0 })),
      );
      // "At dawn" abilities are treated as coming back with the long rest,
      // which is when nearly every table's dawn falls.
      await restoreResources(["short", "long", "dawn"]);
      toast.success(t("char.longRestDone"));
      startRefresh(() => router.refresh());
    } catch {
      toast.error(t("npc.saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h3 className="mb-3 font-medium">{t("char.hitDiceRests")}</h3>
      <div className="mb-3 flex items-center gap-3">
        <div className="text-center">
          <p className="text-2xl font-semibold tabular-nums">{available}</p>
          <p className="text-xs text-muted-foreground">{t("char.availableOf", { total })}</p>
        </div>
        <div className="h-10 w-px bg-border" />
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: total }, (_, i) => (
            <div
              key={i}
              className={`size-5 rounded-sm border ${
                i < available
                  ? "border-primary bg-primary/20"
                  : "border-border bg-muted/20 opacity-40"
              }`}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={shortRest} disabled={busy}>
          {t("char.shortRest")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={spendHitDie}
          disabled={available <= 0 || busy}
        >
          {t("char.spendHitDie", { die: hitDie })}
        </Button>
        <Button variant="outline" size="sm" onClick={longRest} disabled={busy}>
          {t("char.longRest")}
        </Button>
      </div>
    </div>
  );
}

/* ── Character Magic Items tab ────────────────────────────────────────────── */

function CharacterMagicItemsTab({ characterId, campaignId }: { characterId: number; campaignId: number }) {
  const t = useT();
  const [items, setItems] = useState<MagicItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/magic-items?campaignId=${campaignId}&characterId=${characterId}`)
      .then((r) => r.json())
      .then((items: MagicItem[]) => setItems(items))
      .catch(() => toast.error(t("char.magicItemsFailed")))
      .finally(() => setLoading(false));
  }, [characterId, campaignId, t]);

  if (loading) return <p className="py-8 text-center text-sm text-muted-foreground">{t("common.loading")}</p>;

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-12 text-center">
        <Sparkles className="size-8 text-muted-foreground/40" />
        <p className="text-sm text-muted-foreground">{t("char.noMagicItems")}</p>
        <p className="text-xs text-muted-foreground">{t("char.assignMagicItems")}</p>
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <div key={item.id} className="rounded-xl border border-border bg-card p-4">
          <h3 className="font-semibold">{item.name}</h3>
          <p className="text-xs capitalize text-muted-foreground">{term(t, "rarity", item.rarity)} · {term(t, "item", item.itemType)}</p>
          {item.description && (
            <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{item.description}</p>
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {item.requiresAttunement && (
              <Badge variant="secondary" className={item.isAttuned ? "bg-primary/15 text-primary" : ""}>
                {item.isAttuned ? t("item.attuned") : t("item.needsAttunement")}
              </Badge>
            )}
            {item.isCursed && <Badge variant="destructive">{t("item.cursed")}</Badge>}
            {item.charges !== null && (
              <Badge variant="outline">{t("item.chargesN", { charges: `item.charges${item.chargesMax !== null ? `/${item.chargesMax}` : ""}` })}</Badge>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
