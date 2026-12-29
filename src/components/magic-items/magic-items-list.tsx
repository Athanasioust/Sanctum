"use client";

import { useState } from "react";
import { Plus, Sparkles, Pencil, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field } from "@/components/shared/form";
import { EmptyState } from "@/components/shared/empty-state";
import { api } from "@/lib/client";
import { VirtualGrid } from "@/components/shared/virtual-grid";
import {
  BulkToolbar,
  SelectOverlay,
  useBulkDelete,
  useBulkSelection,
} from "@/components/shared/bulk-select";
import { rarityClasses } from "@/lib/ui";
import type { MagicItem, Character } from "@/db/schema";
import { useT } from "@/components/i18n/i18n-provider";
import { term } from "@/lib/i18n/terms";
import { fold, foldedIncludes } from "@/lib/text/fold";

const RARITIES = ["common", "uncommon", "rare", "very rare", "legendary", "artifact"] as const;
const ITEM_TYPES = [
  "armor", "potion", "ring", "rod", "scroll", "staff", "wand", "weapon", "wondrous",
] as const;

type FormState = {
  name: string;
  itemType: string;
  rarity: string;
  description: string;
  requiresAttunement: boolean;
  isAttuned: boolean;
  charges: string;
  chargesMax: string;
  rechargeCondition: string;
  isCursed: boolean;
  characterId: string;
  notes: string;
};

const BLANK: FormState = {
  name: "",
  itemType: "wondrous",
  rarity: "common",
  description: "",
  requiresAttunement: false,
  isAttuned: false,
  charges: "",
  chargesMax: "",
  rechargeCondition: "",
  isCursed: false,
  characterId: "",
  notes: "",
};

function MagicItemDialog({
  campaignId,
  characters,
  initial,
  itemId,
  onSaved,
  trigger,
}: {
  campaignId: number;
  characters: Pick<Character, "id" | "name">[];
  initial?: FormState;
  itemId?: number;
  onSaved: (item: MagicItem) => void;
  trigger: React.ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(initial ?? BLANK);
  const [saving, setSaving] = useState(false);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function save() {
    if (!form.name.trim()) { toast.error(t("atlas.nameRequired")); return; }
    setSaving(true);
    try {
      const payload = {
        campaignId,
        name: form.name.trim(),
        itemType: form.itemType,
        rarity: form.rarity,
        description: form.description,
        requiresAttunement: form.requiresAttunement,
        isAttuned: form.isAttuned,
        charges: form.charges !== "" ? parseInt(form.charges, 10) : null,
        chargesMax: form.chargesMax !== "" ? parseInt(form.chargesMax, 10) : null,
        rechargeCondition: form.rechargeCondition,
        isCursed: form.isCursed,
        characterId: form.characterId ? parseInt(form.characterId, 10) : null,
        notes: form.notes,
      };
      const saved: MagicItem = itemId
        ? await api.patch(`/api/magic-items/${itemId}`, payload)
        // Items written here are the DM's own; the marker keeps them
        // distinguishable from anything Sanctum ships or imports.
        : await api.post("/api/magic-items", { ...payload, source: "homebrew" });
      onSaved(saved);
      toast.success(itemId ? t("magic.updated") : t("magic.created"));
      setOpen(false);
      if (!itemId) setForm(BLANK);
    } catch {
      toast.error(t("magic.saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{itemId ? t("magic.edit") : t("magic.new")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
          <Field label={t("common.name")} required>
            <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder={t("magic.namePlaceholder")} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("common.type")}>
              <Select value={form.itemType} onValueChange={(v) => set("itemType", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ITEM_TYPES.map((v) => <SelectItem key={v} value={v} className="capitalize">{term(t, "item", v)}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("magic.rarity")}>
              <Select value={form.rarity} onValueChange={(v) => set("rarity", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {RARITIES.map((r) => <SelectItem key={r} value={r} className="capitalize">{term(t, "rarity", r)}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label={t("common.description")}>
            <Textarea value={form.description} onChange={(e) => set("description", e.target.value)} rows={3} placeholder={t("magic.descriptionPlaceholder")} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("magic.charges")}>
              <Input type="number" min={0} value={form.charges} onChange={(e) => set("charges", e.target.value)} placeholder={t("magic.current")} />
            </Field>
            <Field label={t("magic.maxCharges")}>
              <Input type="number" min={0} value={form.chargesMax} onChange={(e) => set("chargesMax", e.target.value)} placeholder={t("magic.maximum")} />
            </Field>
          </div>
          <Field label={t("magic.recharge")}>
            <Input value={form.rechargeCondition} onChange={(e) => set("rechargeCondition", e.target.value)} placeholder={t("magic.rechargePlaceholder")} />
          </Field>
          {characters.length > 0 && (
            <Field label={t("magic.heldBy")}>
              <Select value={form.characterId} onValueChange={(v) => set("characterId", v)}>
                <SelectTrigger><SelectValue placeholder={t("magic.unassigned")} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">{t("magic.unassigned")}</SelectItem>
                  {characters.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          )}
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={form.requiresAttunement} onChange={(e) => set("requiresAttunement", e.target.checked)} className="rounded" />
              {t("magic.requiresAttunement")}
            </label>
            {form.requiresAttunement && (
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={form.isAttuned} onChange={(e) => set("isAttuned", e.target.checked)} className="rounded" />
                {t("item.attuned")}
              </label>
            )}
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={form.isCursed} onChange={(e) => set("isCursed", e.target.checked)} className="rounded" />
              {t("item.cursed")}
            </label>
          </div>
          <Field label={t("common.notes")}>
            <Textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={2} placeholder={t("common.dmNotesPlaceholder")} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>{t("action.cancel")}</Button>
          <Button onClick={save} disabled={saving}>{saving ? t("common.saving") : t("action.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function MagicItemsList({
  campaignId,
  initialItems,
  characters,
}: {
  campaignId: number;
  initialItems: MagicItem[];
  characters: Pick<Character, "id" | "name">[];
}) {
  const t = useT();
  const [items, setItems] = useState<MagicItem[]>(initialItems);
  const [search, setSearch] = useState("");

  function upsert(item: MagicItem) {
    setItems((prev) => {
      const exists = prev.some((x) => x.id === item.id);
      return exists ? prev.map((x) => (x.id === item.id ? item : x)) : [item, ...prev];
    });
  }

  async function remove(item: MagicItem) {
    if (!confirm(t("common.deleteQuoted", { name: item.name }))) return;
    try {
      await api.delete(`/api/magic-items/${item.id}`);
      setItems((prev) => prev.filter((x) => x.id !== item.id));
      toast.success(t("delete.item.done"));
    } catch {
      toast.error(t("magic.deleteFailed"));
    }
  }

  async function adjustCharge(item: MagicItem, delta: number) {
    if (item.charges === null) return;
    const next = Math.max(0, Math.min(item.charges + delta, item.chargesMax ?? Infinity));
    try {
      const saved: MagicItem = await api.patch(`/api/magic-items/${item.id}`, { charges: next });
      upsert(saved);
    } catch {
      toast.error(t("magic.chargesFailed"));
    }
  }

  const visible = items.filter(
    (i) => !search || foldedIncludes(i.name, fold(search.trim())),
  );
  const selection = useBulkSelection(visible.map((i) => i.id));
  const deleteMany = useBulkDelete<MagicItem>({
    entity: "magicItems",
    campaignId,
    onDeleted: (ids) => setItems((prev) => prev.filter((x) => !ids.includes(x.id))),
    onRestored: (rows) => setItems((prev) => [...rows, ...prev]),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("magic.search")}
          className="sm:max-w-xs"
        />
        <div className="flex flex-wrap items-center gap-2">
          <BulkToolbar selection={selection} total={visible.length} onDelete={deleteMany} />
          <MagicItemDialog
            campaignId={campaignId}
            characters={characters}
            onSaved={upsert}
            trigger={
              <Button data-create-trigger size="sm">
                <Plus className="size-4" /> {t("magic.newButton")}
              </Button>
            }
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title={t("magic.none")}
          description={t("magic.noneHint")}
        />
      ) : (
        <VirtualGrid
          items={visible}
          getKey={(item) => item.id}
          gapClass="gap-3"
          rowGapClass="pb-3"
          render={(item) => {
            const holder = characters.find((c) => c.id === item.characterId);
            return (
              <div key={item.id} data-record={`magic_item-${item.id}`} className="relative rounded-xl border border-border bg-card p-4">
                <SelectOverlay selection={selection} id={item.id} label={item.name} />
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold">{item.name}</h3>
                    <p className={`text-xs capitalize font-medium ${rarityClasses(item.rarity)}`}>
                      {t("magic.typeAndRarity", { rarity: term(t, "rarity", item.rarity), type: term(t, "item", item.itemType) })}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <MagicItemDialog
                      campaignId={campaignId}
                      characters={characters}
                      initial={{
                        name: item.name,
                        itemType: item.itemType,
                        rarity: item.rarity,
                        description: item.description,
                        requiresAttunement: item.requiresAttunement,
                        isAttuned: item.isAttuned,
                        charges: item.charges !== null ? String(item.charges) : "",
                        chargesMax: item.chargesMax !== null ? String(item.chargesMax) : "",
                        rechargeCondition: item.rechargeCondition,
                        isCursed: item.isCursed,
                        characterId: item.characterId ? String(item.characterId) : "",
                        notes: item.notes,
                      }}
                      itemId={item.id}
                      onSaved={upsert}
                      trigger={
                        <Button variant="ghost" size="icon" className="size-7" aria-label={t("common.editNamed", { name: item.name })}>
                          <Pencil className="size-3.5" />
                        </Button>
                      }
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 text-danger hover:text-danger"
                      onClick={() => remove(item)}
                      aria-label={t("common.deleteNamed", { name: item.name })}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>

                {item.description && (
                  <p className="mb-2 line-clamp-2 text-xs text-muted-foreground">{item.description}</p>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {item.requiresAttunement && (
                    <Badge variant="secondary" className={item.isAttuned ? "bg-primary/15 text-primary" : ""}>
                      {item.isAttuned ? t("item.attuned") : t("item.needsAttunement")}
                    </Badge>
                  )}
                  {item.isCursed && <Badge variant="destructive">{t("item.cursed")}</Badge>}
                  {item.source === "homebrew" && <Badge variant="secondary">{t("magic.homebrewBadge")}</Badge>}
                  {holder && <Badge variant="outline">{holder.name}</Badge>}
                </div>

                {item.charges !== null && (
                  <div className="mt-3 flex items-center gap-2">
                    <Zap className="size-3.5 text-amber-400" />
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => adjustCharge(item, -1)}
                        className="flex size-6 items-center justify-center rounded border border-border text-sm hover:bg-muted disabled:opacity-40"
                        disabled={item.charges <= 0}
                      >
                        −
                      </button>
                      <span className="min-w-[3ch] text-center text-sm font-medium">
                        {item.charges}{item.chargesMax !== null ? `/${item.chargesMax}` : ""}
                      </span>
                      <button
                        onClick={() => adjustCharge(item, 1)}
                        className="flex size-6 items-center justify-center rounded border border-border text-sm hover:bg-muted disabled:opacity-40"
                        disabled={item.chargesMax !== null && item.charges >= item.chargesMax}
                      >
                        +
                      </button>
                    </div>
                    <span className="text-xs text-muted-foreground">{t("magic.chargesWord")}</span>
                  </div>
                )}
              </div>
            );
          }}
        />
      )}
    </div>
  );
}
