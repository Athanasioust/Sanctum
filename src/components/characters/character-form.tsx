"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Field, FormSection } from "@/components/shared/form";
import { AbilityScoresEditor } from "@/components/shared/ability-scores-editor";
import { CheckboxGroup } from "@/components/shared/checkbox-group";
import { Combobox } from "@/components/shared/combobox";
import { ObjectListEditor } from "@/components/shared/object-list-editor";
import { HomebrewFeatPicker } from "@/components/characters/homebrew-feat-picker";
import { useCampaignOptions } from "@/components/campaigns/campaign-options-context";
import { api } from "@/lib/client";
import {
  ABILITIES,
  SKILLS,
  DAMAGE_TYPES,
  CONDITIONS,
  LANGUAGES,
  ALIGNMENTS,
  EXHAUSTION_EFFECTS,
} from "@/lib/constants";
import {
  BACKGROUND_CATALOG,
  CLASS_CATALOG,
  RACE_CATALOG,
  optionsFor,
  subclassOptions,
  withCampaignValues,
} from "@/lib/character-options";
import { abilityModifier, proficiencyBonusForLevel, formatModifier } from "@/lib/dnd";
import { cn } from "@/lib/utils";
import type { Character, MulticlassEntry } from "@/db/schema";
import { useT } from "@/components/i18n/i18n-provider";
import { Rich } from "@/components/i18n/rich";
import { term } from "@/lib/i18n/terms";

type Props = { campaignId: number; character?: Character };

let multiclassKeyCounter = 0;
const nextMulticlassKey = () => `mc-${multiclassKeyCounter++}`;

function defaults(campaignId: number) {
  return {
    campaignId,
    name: "",
    race: "",
    class: "",
    subclass: "",
    level: 1,
    background: "",
    alignment: "",
    experiencePoints: 0,
    str: 10,
    dex: 10,
    con: 10,
    int: 10,
    wis: 10,
    cha: 10,
    hpMax: 10,
    hpCurrent: 10,
    hpTemp: 0,
    armorClass: 10,
    speed: 30,
    initiativeBonus: 0,
    initiative: 0,
    darkvision: 0,
    savingThrowProficiencies: [] as string[],
    skillProficiencies: [] as string[],
    resistances: [] as string[],
    immunities: [] as string[],
    vulnerabilities: [] as string[],
    languages: [] as string[],
    featuresAndTraits: [] as { name: string; description: string }[],
    ideals: "",
    bonds: "",
    flaws: "",
    personalityTraits: "",
    backstory: "",
    feats: [] as { name: string; description: string }[],
    multiclassInfo: [] as MulticlassEntry[],
    conditions: [] as string[],
    exhaustionLevel: 0,
    notes: "",
  };
}

type CharacterFormState = ReturnType<typeof defaults>;

export function CharacterForm({ campaignId, character }: Props) {
  const t = useT();
  const router = useRouter();
  const { rulebooks, used } = useCampaignOptions();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<CharacterFormState>(() => {
    const base = defaults(campaignId);
    if (!character) return base;
    const merged = { ...base };
    for (const key of Object.keys(base) as (keyof CharacterFormState)[]) {
      const value = (character as Record<string, unknown>)[key];
      if (value !== undefined && value !== null) {
        (merged as Record<string, unknown>)[key] = value;
      }
    }
    return merged;
  });

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  // Keep Current HP in step with Max HP while the character is at full health
  // (or has no HP yet), so a freshly-entered Max HP is immediately combat-ready
  // without having to type the value twice.
  function setHpMax(next: number) {
    setForm((f) => ({
      ...f,
      hpMax: next,
      hpCurrent:
        f.hpCurrent === f.hpMax || f.hpCurrent === 0 ? next : f.hpCurrent,
    }));
  }

  // The checkbox is tracked separately from the range so clearing the number
  // box mid-edit doesn't collapse the field out from under the cursor.
  const [hasDarkvision, setHasDarkvision] = useState(() => (character?.darkvision ?? 0) > 0);

  function toggleDarkvision(on: boolean) {
    setHasDarkvision(on);
    set("darkvision", on ? form.darkvision || 60 : 0);
  }

  const proficiencyBonus = useMemo(
    () => proficiencyBonusForLevel(form.level),
    [form.level],
  );

  const raceChoices = useMemo(
    () =>
      withCampaignValues(
        optionsFor(RACE_CATALOG, rulebooks).map((value) => ({ value })),
        used.races,
        t.locale,
      ),
    [rulebooks, used.races, t.locale],
  );
  const classChoices = useMemo(
    () =>
      withCampaignValues(
        optionsFor(CLASS_CATALOG, rulebooks).map((value) => ({ value })),
        used.classes,
        t.locale,
      ),
    [rulebooks, used.classes, t.locale],
  );
  const backgroundChoices = useMemo(
    () =>
      withCampaignValues(
        optionsFor(BACKGROUND_CATALOG, rulebooks).map((value) => ({ value })),
        used.backgrounds,
        t.locale,
      ),
    [rulebooks, used.backgrounds, t.locale],
  );
  const subclassChoices = useMemo(
    () => withCampaignValues(subclassOptions(form.class, rulebooks), used.subclasses, t.locale),
    [form.class, rulebooks, used.subclasses, t.locale],
  );
  const perceptionProficient = form.skillProficiencies.includes("perception");
  const passivePerception =
    10 +
    abilityModifier(form.wis) +
    (perceptionProficient ? proficiencyBonus : 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) {
      setError(t("char.nameRequired"));
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setPending(true);
    setError(null);
    const payload = {
      ...form,
      proficiencyBonus,
      passivePerception,
    };
    try {
      if (character) {
        await api.patch(`/api/characters/${character.id}`, payload);
        toast.success(t("char.saved"));
        router.push(`/campaign/${campaignId}/characters/${character.id}`);
      } else {
        const created = await api.post<Character>("/api/characters", payload);
        toast.success(t("char.created"));
        router.push(`/campaign/${campaignId}/characters/${created.id}`);
      }
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : t("char.saveFailed");
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8 pb-24">
      {error ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-danger">
          {error}
        </div>
      ) : null}

      {/* Identity */}
      <FormSection title={t("char.identity")}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("common.name")} htmlFor="name" required className="sm:col-span-2">
            <Input
              id="name"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder={t("char.namePlaceholder")}
            />
          </Field>
          <Field label={t("char.race")} htmlFor="race">
            <Combobox
              id="race"
              value={form.race}
              onValueChange={(v) => set("race", v)}
              options={raceChoices}
              placeholder={t("char.selectRace")}
            />
          </Field>
          <Field label={t("char.class")} htmlFor="class">
            <Combobox
              id="class"
              value={form.class}
              onValueChange={(v) => set("class", v)}
              options={classChoices}
              placeholder={t("char.selectClass")}
            />
          </Field>
          <Field
            label={t("char.subclass")}
            htmlFor="subclass"
            hint={form.class ? undefined : t("char.subclassHint")}
          >
            <Combobox
              id="subclass"
              value={form.subclass}
              onValueChange={(v) => set("subclass", v)}
              options={subclassChoices}
              placeholder={t("char.selectSubclass")}
            />
          </Field>
          <Field label={t("common.level")}>
            <Select value={String(form.level)} onValueChange={(v) => set("level", Number(v))}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Array.from({ length: 20 }, (_, i) => i + 1).map((l) => (
                  <SelectItem key={l} value={String(l)}>{t("spells.levelN", { level: l })}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("char.alignment")}>
            <Select value={form.alignment || "none"} onValueChange={(v) => set("alignment", v === "none" ? "" : v)}>
              <SelectTrigger className="w-full"><SelectValue placeholder={t("bulk.select")} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("common.none")}</SelectItem>
                {ALIGNMENTS.map((a) => (
                  <SelectItem key={a} value={a}>{term(t, "alignment", a)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("char.xpPoints")} htmlFor="xp">
            <Input id="xp" type="number" min={0} value={form.experiencePoints} onChange={(e) => set("experiencePoints", Number(e.target.value || 0))} />
          </Field>
          <Field label={t("char.proficiencyBonus")} hint={t("char.autoFromLevel")}>
            <Input value={formatModifier(proficiencyBonus)} readOnly className="bg-muted/50" />
          </Field>
        </div>
      </FormSection>

      {/* Combat */}
      <FormSection title={t("nav.combat")}>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <Field label={t("char.armorClass")}>
            <Input type="number" value={form.armorClass} onChange={(e) => set("armorClass", Number(e.target.value || 0))} />
          </Field>
          <Field label={t("char.maxHp")}>
            <Input type="number" value={form.hpMax} onChange={(e) => setHpMax(Number(e.target.value || 0))} />
          </Field>
          <Field label={t("char.currentHp")}>
            <Input type="number" value={form.hpCurrent} onChange={(e) => set("hpCurrent", Number(e.target.value || 0))} />
          </Field>
          <Field label={t("char.tempHp")}>
            <Input type="number" value={form.hpTemp} onChange={(e) => set("hpTemp", Number(e.target.value || 0))} />
          </Field>
          <Field label={t("char.speed")}>
            <Input type="number" value={form.speed} onChange={(e) => set("speed", Number(e.target.value || 0))} />
          </Field>
          <Field label={t("char.initiativeBonus")} hint={t("char.dexMod", { modifier: formatModifier(abilityModifier(form.dex)) })}>
            <Input type="number" value={form.initiativeBonus} onChange={(e) => set("initiativeBonus", Number(e.target.value || 0))} />
          </Field>
          <Field label={t("player.initiative")} hint={t("char.initiativeHint")}>
            <Input type="number" value={form.initiative} onChange={(e) => set("initiative", Number(e.target.value || 0))} />
          </Field>
        </div>
        <p className="text-sm text-muted-foreground">
          <Rich
            text={t("char.passivePerceptionAuto")}
            parts={{ value: <span className="font-medium text-foreground">{passivePerception}</span> }}
          />
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <label
            className={cn(
              "flex cursor-pointer items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-sm transition-colors",
              hasDarkvision ? "border-primary/50 bg-primary/10" : "hover:bg-muted",
            )}
          >
            <Checkbox
              checked={hasDarkvision}
              onCheckedChange={(c) => toggleDarkvision(c === true)}
            />
            <span className="select-none">{t("char.darkvision")}</span>
          </label>
          {hasDarkvision ? (
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={0}
                step={30}
                className="w-24"
                value={form.darkvision}
                onChange={(e) => set("darkvision", Math.max(0, Number(e.target.value || 0)))}
                aria-label={t("char.darkvisionLabel")}
              />
              <span className="text-sm text-muted-foreground">{t("char.darkvisionUnit")}</span>
            </div>
          ) : null}
        </div>
      </FormSection>

      {/* Ability Scores */}
      <FormSection title={t("char.abilityScores")} description={t("char.modifiersAuto")}>
        <AbilityScoresEditor
          scores={form}
          onChange={(key, value) => set(key, value)}
        />
      </FormSection>

      {/* Proficiencies */}
      <FormSection title={t("char.saveProficiencies")}>
        <CheckboxGroup
          columns={3}
          options={ABILITIES.map((a) => ({ value: a.key, label: term(t, "ability", a.key) }))}
          value={form.savingThrowProficiencies}
          onChange={(v) => set("savingThrowProficiencies", v)}
        />
      </FormSection>

      <FormSection title={t("char.skillProficiencies")}>
        <CheckboxGroup
          columns={3}
          options={SKILLS.map((s) => ({ value: s.key, label: term(t, "skill", s.key) }))}
          value={form.skillProficiencies}
          onChange={(v) => set("skillProficiencies", v)}
        />
      </FormSection>

      {/* Defenses */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <FormSection title={t("char.resistances")}>
          <CheckboxGroup columns={1} options={DAMAGE_TYPES.map((v) => ({ value: v, label: term(t, "damage", v) }))} value={form.resistances} onChange={(v) => set("resistances", v)} />
        </FormSection>
        <FormSection title={t("char.immunities")}>
          <CheckboxGroup columns={1} options={DAMAGE_TYPES.map((v) => ({ value: v, label: term(t, "damage", v) }))} value={form.immunities} onChange={(v) => set("immunities", v)} />
        </FormSection>
        <FormSection title={t("char.vulnerabilities")}>
          <CheckboxGroup columns={1} options={DAMAGE_TYPES.map((v) => ({ value: v, label: term(t, "damage", v) }))} value={form.vulnerabilities} onChange={(v) => set("vulnerabilities", v)} />
        </FormSection>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <FormSection title={t("char.conditionsTitle")}>
          <CheckboxGroup columns={2} options={[...CONDITIONS]} value={form.conditions} onChange={(v) => set("conditions", v)} />
          <Field label={t("char.exhaustionLevel")} className="mt-2">
            <Select value={String(form.exhaustionLevel)} onValueChange={(v) => set("exhaustionLevel", Number(v))}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(EXHAUSTION_EFFECTS).map(([lvl, eff]) => (
                  <SelectItem key={lvl} value={lvl}>{lvl}: {lvl === "0" ? t("char.noExhaustion") : eff}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </FormSection>
        <FormSection title={t("char.languages")}>
          <CheckboxGroup columns={2} options={LANGUAGES.map((v) => ({ value: v, label: term(t, "language", v) }))} value={form.languages} onChange={(v) => set("languages", v)} />
        </FormSection>
      </div>

      {/* Characteristics */}
      <FormSection title={t("char.tab.characteristics")} description={t("char.characteristicsHint")}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("char.personalityTraits")}>
            <Textarea value={form.personalityTraits} onChange={(e) => set("personalityTraits", e.target.value)} rows={3} />
          </Field>
          <Field label={t("char.ideals")}>
            <Textarea value={form.ideals} onChange={(e) => set("ideals", e.target.value)} rows={3} />
          </Field>
          <Field label={t("char.bonds")}>
            <Textarea value={form.bonds} onChange={(e) => set("bonds", e.target.value)} rows={3} />
          </Field>
          <Field label={t("char.flaws")}>
            <Textarea value={form.flaws} onChange={(e) => set("flaws", e.target.value)} rows={3} />
          </Field>
        </div>
      </FormSection>

      {/* Background */}
      <FormSection title={t("char.background")} description={t("char.backgroundHint")}>
        <Field label={t("char.background")} htmlFor="background" className="sm:max-w-sm">
          <Combobox
            id="background"
            value={form.background}
            onValueChange={(v) => set("background", v)}
            options={backgroundChoices}
            placeholder={t("char.selectBackground")}
          />
        </Field>
        <Field label={t("char.backstory")}>
          <Textarea
            value={form.backstory}
            onChange={(e) => set("backstory", e.target.value)}
            rows={6}
            placeholder={t("char.backstoryPlaceholder")}
          />
        </Field>
      </FormSection>

      {/* Features & feats */}
      <FormSection title={t("char.featuresTraits")}>
        <ObjectListEditor
          value={form.featuresAndTraits}
          onChange={(v) => set("featuresAndTraits", v)}
          namePlaceholder={t("char.featureName")}
          addLabel={t("char.addFeature")}
        />
      </FormSection>

      <FormSection title={t("char.feats")}>
        <HomebrewFeatPicker
          campaignId={campaignId}
          value={form.feats}
          onChange={(v) => set("feats", v)}
        />
        <ObjectListEditor
          value={form.feats}
          onChange={(v) => set("feats", v)}
          namePlaceholder={t("char.featName")}
          addLabel={t("char.addFeat")}
        />
      </FormSection>

      {/* Multiclass */}
      <FormSection title={t("char.multiclassing")} description={t("char.multiclassHint")}>
        <MulticlassEditor
          value={form.multiclassInfo}
          onChange={(v) => set("multiclassInfo", v)}
          classChoices={classChoices}
          rulebooks={rulebooks}
          usedSubclasses={used.subclasses}
        />
      </FormSection>

      {/* Notes */}
      <FormSection title={t("common.notes")}>
        <Textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={5} placeholder={t("char.notesPlaceholder")} />
      </FormSection>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 py-3 pl-5 pr-16 backdrop-blur sm:pl-8 sm:pr-44 2xl:pr-8">
        <div className="mx-auto flex max-w-6xl items-center justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => router.back()} disabled={pending}>
            {t("action.cancel")}
          </Button>
          <Button type="submit" disabled={pending}>
            <Save className="size-4" />
            {pending ? t("common.saving") : character ? t("builder.saveChanges") : t("char.create")}
          </Button>
        </div>
      </div>
    </form>
  );
}

function MulticlassEditor({
  value,
  onChange,
  classChoices,
  rulebooks,
  usedSubclasses,
}: {
  value: MulticlassEntry[];
  onChange: (next: MulticlassEntry[]) => void;
  classChoices: { value: string; group?: string }[];
  rulebooks: string[];
  usedSubclasses: string[];
}) {
  const t = useT();
  const [keys, setKeys] = useState<string[]>(() => value.map(nextMulticlassKey));
  // Rebuilt when the array is replaced from outside (a form reset). Adjusting
  // state during render is React's documented pattern for this — no effect.
  if (keys.length !== value.length) setKeys(value.map(nextMulticlassKey));

  function update(i: number, patch: Partial<MulticlassEntry>) {
    onChange(value.map((e, idx) => (idx === i ? { ...e, ...patch } : e)));
  }
  function removeAt(i: number) {
    setKeys((k) => k.filter((_, idx) => idx !== i));
    onChange(value.filter((_, idx) => idx !== i));
  }
  function addClass() {
    setKeys((k) => [...k, nextMulticlassKey()]);
    onChange([...value, { className: "", subclass: "", level: 1 }]);
  }
  return (
    <div className="space-y-3">
      {value.map((entry, i) => (
        <div key={keys[i] ?? i} className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-muted/30 p-3">
          <Field label={t("char.class")} className="flex-1">
            <Combobox
              value={entry.className}
              onValueChange={(v) => update(i, { className: v })}
              options={classChoices}
              placeholder="Wizard"
            />
          </Field>
          <Field label={t("char.subclass")} className="flex-1">
            <Combobox
              value={entry.subclass ?? ""}
              onValueChange={(v) => update(i, { subclass: v })}
              options={withCampaignValues(
                subclassOptions(entry.className, rulebooks),
                usedSubclasses,
                t.locale,
              )}
              placeholder="School of Evocation"
            />
          </Field>
          <Field label={t("common.level")} className="w-24">
            <Input type="number" min={1} value={entry.level} onChange={(e) => update(i, { level: Number(e.target.value || 1) })} />
          </Field>
          <Button type="button" size="icon" variant="ghost" className="text-muted-foreground hover:text-danger" onClick={() => removeAt(i)} aria-label={t("char.removeClass")}>
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={addClass}>
        <Plus className="size-4" /> {t("char.addClass")}
      </Button>
    </div>
  );
}
