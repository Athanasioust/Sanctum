"use client";

import { useState } from "react";
import Link from "next/link";
import { Award, BookOpen, Plus, Sparkles, Swords, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Field } from "@/components/shared/form";
import { EmptyState } from "@/components/shared/empty-state";
import { DeleteIconButton } from "@/components/shared/delete-icon-button";
import { ChipInput } from "@/components/shared/chip-input";
import { api } from "@/lib/client";
import { SPELL_SCHOOLS } from "@/lib/constants";
import type { HomebrewFeat, HomebrewSpell } from "@/db/schema";
import { useT } from "@/components/i18n/i18n-provider";
import { term } from "@/lib/i18n/terms";
import { Rich } from "@/components/i18n/rich";
import type { Translate } from "@/lib/i18n";
import { compareText } from "@/lib/text/sort";

const LEVELS = Array.from({ length: 10 }, (_, i) => i);
const levelLabel = (t: Translate, level: number) =>
  level === 0 ? t("spells.cantrip") : t("common.levelN", { level });

export function HomebrewManager({
  campaignId,
  spells: initialSpells,
  feats: initialFeats,
  monsterCount,
  itemCount,
}: {
  campaignId: number;
  spells: HomebrewSpell[];
  feats: HomebrewFeat[];
  /** Homebrew-marked rows elsewhere, so this page can report the whole picture. */
  monsterCount: number;
  itemCount: number;
}) {
  const t = useT();
  const [spells, setSpells] = useState(initialSpells);
  const [feats, setFeats] = useState(initialFeats);

  return (
    <Tabs defaultValue="spells">
      <TabsList className="mb-4">
        <TabsTrigger value="spells" data-focus-tab="homebrew_spell">
          <Wand2 className="size-4" /> {t("char.tab.spells")}
          {spells.length > 0 && <Badge variant="secondary" className="ml-1.5">{spells.length}</Badge>}
        </TabsTrigger>
        <TabsTrigger value="feats" data-focus-tab="homebrew_feat">
          <Award className="size-4" /> {t("char.feats")}
          {feats.length > 0 && <Badge variant="secondary" className="ml-1.5">{feats.length}</Badge>}
        </TabsTrigger>
        <TabsTrigger value="elsewhere">
          <BookOpen className="size-4" /> {t("hb.tab.monsters")}
        </TabsTrigger>
      </TabsList>

      {/* Spells */}
      <TabsContent value="spells" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {t("hb.spellsHint")}
          </p>
          <SpellDialog
            campaignId={campaignId}
            onSaved={(spell) =>
              setSpells((prev) =>
                [...prev.filter((s) => s.id !== spell.id), spell].sort((a, b) =>
                  compareText(t.locale)(a.name, b.name),
                ),
              )
            }
          />
        </div>

        {spells.length === 0 ? (
          <EmptyState
            icon={Wand2}
            title={t("hb.noSpells")}
            description={t("hb.noSpellsHint")}
          />
        ) : (
          <ul className="space-y-2">
            {spells.map((spell) => (
              <li
                key={spell.id}
                data-record={`homebrew_spell-${spell.id}`}
                className="flex flex-wrap items-start gap-3 rounded-xl border border-border bg-card p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{spell.name}</p>
                    <Badge variant="secondary">{levelLabel(t, spell.level)}</Badge>
                    {spell.school && <Badge variant="secondary">{term(t, "school", spell.school)}</Badge>}
                    {spell.isConcentration && (
                      <Badge className="bg-blue-500/15 text-blue-300">{t("spells.concentration")}</Badge>
                    )}
                  </div>
                  {spell.description && (
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                      {spell.description}
                    </p>
                  )}
                  {spell.classes.length > 0 && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {spell.classes.join(", ")}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <SpellDialog
                    campaignId={campaignId}
                    existing={spell}
                    onSaved={(updated) =>
                      setSpells((prev) =>
                        prev.map((s) => (s.id === updated.id ? updated : s)),
                      )
                    }
                  />
                  <DeleteIconButton
                    kind="spell"
                    title={t("common.deleteQuoted", { name: spell.name })}
                    description={t("hb.deleteSpellBody")}
                    onConfirm={async () => {
                      await api.delete(`/api/homebrew-spells/${spell.id}`);
                      setSpells((prev) => prev.filter((s) => s.id !== spell.id));
                      toast.success(t("delete.spell.done"));
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </TabsContent>

      {/* Feats */}
      <TabsContent value="feats" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {t("hb.featsHint")}
          </p>
          <FeatDialog
            campaignId={campaignId}
            onSaved={(feat) =>
              setFeats((prev) =>
                [...prev.filter((f) => f.id !== feat.id), feat].sort((a, b) =>
                  compareText(t.locale)(a.name, b.name),
                ),
              )
            }
          />
        </div>

        {feats.length === 0 ? (
          <EmptyState
            icon={Award}
            title={t("hb.noFeats")}
            description={t("hb.noFeatsHint")}
          />
        ) : (
          <ul className="space-y-2">
            {feats.map((feat) => (
              <li
                key={feat.id}
                data-record={`homebrew_feat-${feat.id}`}
                className="flex flex-wrap items-start gap-3 rounded-xl border border-border bg-card p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{feat.name}</p>
                  {feat.prerequisite && (
                    <p className="text-xs text-muted-foreground">
                      {t("hb.prerequisite", { prerequisite: feat.prerequisite })}
                    </p>
                  )}
                  {feat.description && (
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                      {feat.description}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <FeatDialog
                    campaignId={campaignId}
                    existing={feat}
                    onSaved={(updated) =>
                      setFeats((prev) => prev.map((f) => (f.id === updated.id ? updated : f)))
                    }
                  />
                  <DeleteIconButton
                    kind="feat"
                    title={t("common.deleteQuoted", { name: feat.name })}
                    onConfirm={async () => {
                      await api.delete(`/api/homebrew-feats/${feat.id}`);
                      setFeats((prev) => prev.filter((f) => f.id !== feat.id));
                      toast.success(t("delete.feat.done"));
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </TabsContent>

      {/* Pointers to where monsters and items already live */}
      <TabsContent value="elsewhere" className="space-y-4">
        <p className="text-sm text-muted-foreground">
          <Rich
            text={t("hb.monstersHint")}
            parts={{ badge: <Badge variant="secondary">{t("magic.homebrewBadge")}</Badge> }}
          />
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ElsewhereCard
            icon={Swords}
            title={t("hb.monsters")}
            count={monsterCount}
            description={t("hb.monstersCard")}
            href={`/campaign/${campaignId}/bestiary/new`}
            browseHref={`/campaign/${campaignId}/npcs?tab=bestiary`}
          />
          <ElsewhereCard
            icon={Sparkles}
            title={t("hb.items")}
            count={itemCount}
            description={t("hb.itemsCard")}
            href={`/campaign/${campaignId}/magic-items`}
            browseHref={`/campaign/${campaignId}/magic-items`}
          />
        </div>
      </TabsContent>
    </Tabs>
  );
}

function ElsewhereCard({
  icon: Icon,
  title,
  count,
  description,
  href,
  browseHref,
}: {
  icon: typeof Swords;
  title: string;
  count: number;
  description: string;
  href: string;
  browseHref: string;
}) {
  const t = useT();
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-1 flex items-center gap-2">
        <Icon className="size-4 text-primary" />
        <h3 className="font-medium">{title}</h3>
        <Badge variant="secondary" className="ml-auto">{t("hb.countBadge", { count })}</Badge>
      </div>
      <p className="mb-3 text-sm text-muted-foreground">{description}</p>
      <div className="flex gap-2">
        <Button size="sm" asChild>
          <Link href={href}><Plus className="size-3.5" /> {t("action.create")}</Link>
        </Button>
        <Button size="sm" variant="outline" asChild>
          <Link href={browseHref}>{t("hb.browse")}</Link>
        </Button>
      </div>
    </div>
  );
}

function SpellDialog({
  campaignId,
  existing,
  onSaved,
}: {
  campaignId: number;
  existing?: HomebrewSpell;
  onSaved: (spell: HomebrewSpell) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [form, setForm] = useState({
    name: existing?.name ?? "",
    level: existing?.level ?? 0,
    school: existing?.school ?? "",
    castingTime: existing?.castingTime ?? "1 action",
    range: existing?.range ?? "",
    components: existing?.components ?? "",
    duration: existing?.duration ?? "Instantaneous",
    description: existing?.description ?? "",
    isConcentration: existing?.isConcentration ?? false,
    classes: existing?.classes ?? ([] as string[]),
  });

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function save() {
    if (!form.name.trim()) {
      toast.error(t("hb.nameSpellFirst"));
      return;
    }
    setPending(true);
    try {
      const saved = existing
        ? await api.patch<HomebrewSpell>(`/api/homebrew-spells/${existing.id}`, form)
        : await api.post<HomebrewSpell>("/api/homebrew-spells", { campaignId, ...form });
      onSaved(saved);
      setOpen(false);
      toast.success(existing ? t("spells.saved") : t("hb.spellCreated"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("npc.saveFailed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {existing ? (
          <Button size="icon-sm" variant="ghost" aria-label={t("common.editNamed", { name: existing.name })}>
            <Wand2 className="size-3.5" />
          </Button>
        ) : (
          <Button><Plus className="size-4" /> {t("hb.newSpellButton")}</Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{existing ? t("spells.edit") : t("hb.newSpell")}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <Field label={t("common.name")} required>
            <Input value={form.name} onChange={(e) => set("name", e.target.value)} autoFocus />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("common.level")}>
              <Select value={String(form.level)} onValueChange={(v) => set("level", Number(v))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LEVELS.map((l) => (
                    <SelectItem key={l} value={String(l)}>{levelLabel(t, l)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("spells.school")}>
              <Select
                value={form.school || "none"}
                onValueChange={(v) => set("school", v === "none" ? "" : v)}
              >
                <SelectTrigger className="w-full"><SelectValue placeholder={t("bulk.select")} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("common.none")}</SelectItem>
                  {SPELL_SCHOOLS.map((s) => (
                    <SelectItem key={s} value={s}>{term(t, "school", s)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("spells.castingTimeLc")}>
              <Input value={form.castingTime} onChange={(e) => set("castingTime", e.target.value)} />
            </Field>
            <Field label={t("spells.range")}>
              <Input value={form.range} onChange={(e) => set("range", e.target.value)} placeholder={t("spells.rangePlaceholderLong")} />
            </Field>
            <Field label={t("spells.components")}>
              <Input value={form.components} onChange={(e) => set("components", e.target.value)} placeholder="V, S, M" />
            </Field>
            <Field label={t("spells.duration")}>
              <Input value={form.duration} onChange={(e) => set("duration", e.target.value)} />
            </Field>
          </div>

          <label className="flex w-fit cursor-pointer items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-sm">
            <Checkbox
              checked={form.isConcentration}
              onCheckedChange={(c) => set("isConcentration", c === true)}
            />
            <span className="select-none">{t("spells.requiresConcentration")}</span>
          </label>

          <Field label={t("hb.classes")} hint={t("hb.classesHint")}>
            <ChipInput
              value={form.classes}
              onChange={(v) => set("classes", v)}
              placeholder="Wizard"
            />
          </Field>

          <Field label={t("common.description")}>
            <Textarea
              rows={6}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder={t("hb.spellPlaceholder")}
            />
          </Field>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
            {t("action.cancel")}
          </Button>
          <Button onClick={save} disabled={pending}>
            {pending ? t("common.saving") : t("hb.saveSpell")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FeatDialog({
  campaignId,
  existing,
  onSaved,
}: {
  campaignId: number;
  existing?: HomebrewFeat;
  onSaved: (feat: HomebrewFeat) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [name, setName] = useState(existing?.name ?? "");
  const [prerequisite, setPrerequisite] = useState(existing?.prerequisite ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");

  async function save() {
    if (!name.trim()) {
      toast.error(t("hb.nameFeatFirst"));
      return;
    }
    setPending(true);
    try {
      const body = { name, prerequisite, description };
      const saved = existing
        ? await api.patch<HomebrewFeat>(`/api/homebrew-feats/${existing.id}`, body)
        : await api.post<HomebrewFeat>("/api/homebrew-feats", { campaignId, ...body });
      onSaved(saved);
      setOpen(false);
      toast.success(existing ? t("hb.featSaved") : t("hb.featCreated"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("npc.saveFailed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {existing ? (
          <Button size="icon-sm" variant="ghost" aria-label={t("common.editNamed", { name: existing.name })}>
            <Award className="size-3.5" />
          </Button>
        ) : (
          <Button><Plus className="size-4" /> {t("hb.newFeatButton")}</Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{existing ? t("hb.editFeat") : t("hb.newFeat")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Field label={t("common.name")} required>
            <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </Field>
          <Field label={t("hb.prerequisiteLabel")} hint={t("hb.optional")}>
            <Input
              value={prerequisite}
              onChange={(e) => setPrerequisite(e.target.value)}
              placeholder={t("hb.prerequisitePlaceholder")}
            />
          </Field>
          <Field label={t("common.description")}>
            <Textarea
              rows={6}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
            {t("action.cancel")}
          </Button>
          <Button onClick={save} disabled={pending}>
            {pending ? t("common.saving") : t("hb.saveFeat")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
