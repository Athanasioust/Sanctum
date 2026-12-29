"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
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
import { ChipInput } from "@/components/shared/chip-input";
import { Combobox } from "@/components/shared/combobox";
import { ObjectListEditor } from "@/components/shared/object-list-editor";
import { useCampaignOptions } from "@/components/campaigns/campaign-options-context";
import { api } from "@/lib/client";
import {
  CLASS_CATALOG,
  RACE_CATALOG,
  optionsFor,
  withCampaignValues,
} from "@/lib/character-options";
import {
  ABILITIES,
  SKILLS,
  DAMAGE_TYPES,
  CONDITIONS,
  LANGUAGES,
  ALIGNMENTS,
  SIZES,
  CHALLENGE_RATINGS,
  CR_XP,
  EXHAUSTION_EFFECTS,
} from "@/lib/constants";
import type { Npc, StatBlockAction } from "@/db/schema";
import { useT } from "@/components/i18n/i18n-provider";
import { term } from "@/lib/i18n/terms";

function defaults(campaignId: number, isTemplate: boolean) {
  return {
    campaignId,
    name: "",
    type: "npc" as "npc" | "monster",
    race: "",
    class: "",
    size: "Medium",
    alignment: "",
    challengeRating: "",
    experiencePoints: 0,
    str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10,
    hpMax: 10,
    hpCurrent: 10,
    armorClass: 10,
    speed: "30 ft.",
    savingThrowProficiencies: [] as string[],
    skillProficiencies: [] as string[],
    resistances: [] as string[],
    immunities: [] as string[],
    vulnerabilities: [] as string[],
    senses: [] as string[],
    languages: [] as string[],
    traits: [] as StatBlockAction[],
    actions: [] as StatBlockAction[],
    reactions: [] as StatBlockAction[],
    legendaryActions: [] as StatBlockAction[],
    lairActions: [] as StatBlockAction[],
    conditions: [] as string[],
    exhaustionLevel: 0,
    isTemplate,
    // Anything hand-authored here is the DM's own content; the SRD bestiary
    // seeder writes its rows without this marker.
    source: "homebrew",
    notes: "",
  };
}

type NpcFormState = ReturnType<typeof defaults>;

export function NpcForm({
  campaignId,
  npc,
  isTemplate = false,
  redirectBase = "npcs",
}: {
  campaignId: number;
  npc?: Npc;
  isTemplate?: boolean;
  redirectBase?: "npcs" | "bestiary";
}) {
  const t = useT();
  const router = useRouter();
  const { rulebooks, used } = useCampaignOptions();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<NpcFormState>(() => {
    const base = defaults(campaignId, isTemplate);
    if (!npc) return base;
    const merged = { ...base };
    for (const key of Object.keys(base) as (keyof NpcFormState)[]) {
      const value = (npc as Record<string, unknown>)[key];
      if (value !== undefined && value !== null) (merged as Record<string, unknown>)[key] = value;
    }
    return merged;
  });

  function set<K extends keyof NpcFormState>(key: K, value: NpcFormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  // Keep Current HP in step with Max HP while the creature is at full health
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

  function onCrChange(cr: string) {
    setForm((f) => ({
      ...f,
      challengeRating: cr,
      experiencePoints: CR_XP[cr] ?? f.experiencePoints,
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) {
      setError(t("char.nameRequired"));
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setPending(true);
    setError(null);
    try {
      let savedId = npc?.id;
      if (npc) {
        await api.patch(`/api/npcs/${npc.id}`, form);
        toast.success(t("npc.saved"));
      } else {
        const created = await api.post<Npc>("/api/npcs", form);
        savedId = created.id;
        toast.success(t("npc.created"));
      }
      router.push(`/campaign/${campaignId}/${redirectBase}/${savedId}`);
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : t("npc.saveFailed");
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8 pb-24">
      {error ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-danger">{error}</div>
      ) : null}

      <FormSection title={t("char.identity")}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t("common.name")} required className="sm:col-span-2 lg:col-span-3">
            <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder={t("npc.namePlaceholder")} />
          </Field>
          <Field label={t("common.type")}>
            <Select value={form.type} onValueChange={(v) => set("type", v as "npc" | "monster")}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="npc">{t("atlas.link.npc")}</SelectItem>
                <SelectItem value="monster">{t("npc.kindMonster")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("npc.size")}>
            <Select value={form.size} onValueChange={(v) => set("size", v)}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{SIZES.map((s) => <SelectItem key={s} value={s}>{term(t, "size", s)}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label={t("char.alignment")}>
            <Select value={form.alignment || "none"} onValueChange={(v) => set("alignment", v === "none" ? "" : v)}>
              <SelectTrigger className="w-full"><SelectValue placeholder="-" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("common.none")}</SelectItem>
                {ALIGNMENTS.map((a) => <SelectItem key={a} value={a}>{term(t, "alignment", a)}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("npc.raceKind")}>
            <Combobox
              value={form.race}
              onValueChange={(v) => set("race", v)}
              options={withCampaignValues(
                optionsFor(RACE_CATALOG, rulebooks).map((value) => ({ value })),
                used.races,
                t.locale,
              )}
              placeholder={t("npc.raceKindPlaceholder")}
              searchPlaceholder={t("npc.searchKind")}
            />
          </Field>
          <Field label={t("npc.classOptional")}>
            <Combobox
              value={form.class}
              onValueChange={(v) => set("class", v)}
              options={withCampaignValues(
                optionsFor(CLASS_CATALOG, rulebooks).map((value) => ({ value })),
                used.classes,
                t.locale,
              )}
              placeholder={t("char.selectClass")}
            />
          </Field>
          <Field label={t("npc.cr")}>
            <Select value={form.challengeRating || "none"} onValueChange={(v) => onCrChange(v === "none" ? "" : v)}>
              <SelectTrigger className="w-full"><SelectValue placeholder="-" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("common.none")}</SelectItem>
                {CHALLENGE_RATINGS.map((c) => <SelectItem key={c} value={c}>{t("stat.cr", { cr: c })}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("char.xpPoints")} hint={t("npc.crHint")}>
            <Input type="number" min={0} value={form.experiencePoints} onChange={(e) => set("experiencePoints", Number(e.target.value || 0))} />
          </Field>
        </div>
      </FormSection>

      <FormSection title={t("npc.defense")}>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label={t("char.armorClass")}>
            <Input type="number" value={form.armorClass} onChange={(e) => set("armorClass", Number(e.target.value || 0))} />
          </Field>
          <Field label={t("char.maxHp")}>
            <Input type="number" value={form.hpMax} onChange={(e) => setHpMax(Number(e.target.value || 0))} />
          </Field>
          <Field label={t("char.currentHp")}>
            <Input type="number" value={form.hpCurrent} onChange={(e) => set("hpCurrent", Number(e.target.value || 0))} />
          </Field>
          <Field label={t("char.speed")}>
            <Input value={form.speed} onChange={(e) => set("speed", e.target.value)} placeholder={t("npc.speedPlaceholder")} />
          </Field>
        </div>
      </FormSection>

      <FormSection title={t("char.abilityScores")}>
        <AbilityScoresEditor scores={form} onChange={(key, value) => set(key, value)} />
      </FormSection>

      <FormSection title={t("char.saveProficiencies")}>
        <CheckboxGroup columns={3} options={ABILITIES.map((a) => ({ value: a.key, label: term(t, "ability", a.key) }))} value={form.savingThrowProficiencies} onChange={(v) => set("savingThrowProficiencies", v)} />
      </FormSection>
      <FormSection title={t("char.skillProficiencies")}>
        <CheckboxGroup columns={3} options={SKILLS.map((s) => ({ value: s.key, label: term(t, "skill", s.key) }))} value={form.skillProficiencies} onChange={(v) => set("skillProficiencies", v)} />
      </FormSection>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <FormSection title={t("char.resistances")}><CheckboxGroup columns={1} options={DAMAGE_TYPES.map((v) => ({ value: v, label: term(t, "damage", v) }))} value={form.resistances} onChange={(v) => set("resistances", v)} /></FormSection>
        <FormSection title={t("char.immunities")}><CheckboxGroup columns={1} options={DAMAGE_TYPES.map((v) => ({ value: v, label: term(t, "damage", v) }))} value={form.immunities} onChange={(v) => set("immunities", v)} /></FormSection>
        <FormSection title={t("char.vulnerabilities")}><CheckboxGroup columns={1} options={DAMAGE_TYPES.map((v) => ({ value: v, label: term(t, "damage", v) }))} value={form.vulnerabilities} onChange={(v) => set("vulnerabilities", v)} /></FormSection>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <FormSection title={t("npc.senses")}><ChipInput value={form.senses} onChange={(v) => set("senses", v)} placeholder={t("npc.sensesPlaceholder")} /></FormSection>
        <FormSection title={t("char.languages")}><CheckboxGroup columns={2} options={LANGUAGES.map((v) => ({ value: v, label: term(t, "language", v) }))} value={form.languages} onChange={(v) => set("languages", v)} /></FormSection>
      </div>

      <FormSection title={t("npc.traits")}><ObjectListEditor value={form.traits} onChange={(v) => set("traits", v)} namePlaceholder={t("npc.traitName")} addLabel={t("npc.addTrait")} /></FormSection>
      <FormSection title={t("npc.actions")}><ObjectListEditor value={form.actions} onChange={(v) => set("actions", v)} namePlaceholder={t("npc.actionName")} addLabel={t("npc.addAction")} /></FormSection>
      <FormSection title={t("npc.reactions")}><ObjectListEditor value={form.reactions} onChange={(v) => set("reactions", v)} namePlaceholder={t("npc.reactionName")} addLabel={t("npc.addReaction")} /></FormSection>
      <FormSection title={t("npc.legendaryActions")}><ObjectListEditor value={form.legendaryActions} onChange={(v) => set("legendaryActions", v)} namePlaceholder={t("combat.logLegendary")} addLabel={t("npc.addLegendary")} /></FormSection>
      <FormSection title={t("combat.lairRow")}><ObjectListEditor value={form.lairActions} onChange={(v) => set("lairActions", v)} namePlaceholder={t("combat.lairUsed")} addLabel={t("npc.addLair")} /></FormSection>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <FormSection title={t("char.conditionsTitle")}>
          <CheckboxGroup columns={2} options={[...CONDITIONS]} value={form.conditions} onChange={(v) => set("conditions", v)} />
          <Field label={t("char.exhaustionLevel")} className="mt-2">
            <Select value={String(form.exhaustionLevel)} onValueChange={(v) => set("exhaustionLevel", Number(v))}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(EXHAUSTION_EFFECTS).map(([lvl, eff]) => <SelectItem key={lvl} value={lvl}>{lvl}: {lvl === "0" ? t("char.noExhaustion") : eff}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        </FormSection>
        <FormSection title={t("npc.notesBestiary")}>
          <Textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={4} placeholder={t("npc.notesPlaceholder")} />
          <label className="mt-3 flex items-center gap-2 text-sm">
            <Checkbox checked={form.isTemplate} onCheckedChange={(c) => set("isTemplate", c === true)} />
            {t("npc.reusable")}
          </label>
        </FormSection>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 py-3 pl-5 pr-16 backdrop-blur sm:pl-8 sm:pr-44 2xl:pr-8">
        <div className="mx-auto flex max-w-6xl items-center justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => router.back()} disabled={pending}>{t("action.cancel")}</Button>
          <Button type="submit" disabled={pending}>
            <Save className="size-4" />
            {pending ? t("common.saving") : npc ? t("builder.saveChanges") : t("action.create")}
          </Button>
        </div>
      </div>
    </form>
  );
}
