"use client";

import { useState } from "react";
import { Plus, Pencil, Package } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { Field } from "@/components/shared/form";
import { EmptyState } from "@/components/shared/empty-state";
import { DeleteIconButton } from "@/components/shared/delete-icon-button";
import { api } from "@/lib/client";
import { ITEM_RARITIES } from "@/lib/constants";
import { rarityClasses } from "@/lib/ui";
import { cn } from "@/lib/utils";
import type { ShopItem } from "@/db/schema";
import { useT } from "@/components/i18n/i18n-provider";
import { term } from "@/lib/i18n/terms";

export function ShopItemsManager({
  shopId,
  initialItems,
}: {
  shopId: number;
  initialItems: ShopItem[];
}) {
  const t = useT();
  const [items, setItems] = useState(initialItems);

  function upsert(item: ShopItem) {
    setItems((prev) =>
      prev.some((i) => i.id === item.id) ? prev.map((i) => (i.id === item.id ? item : i)) : [...prev, item],
    );
  }

  async function remove(id: number) {
    setItems((prev) => prev.filter((i) => i.id !== id));
    try {
      await api.delete(`/api/shop-items/${id}`);
      toast.success(t("inv.removed"));
    } catch {
      toast.error(t("shop.removeFailed"));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-lg font-semibold">{t("char.tab.inventory")}</h2>
        <ItemDialog shopId={shopId} onSaved={upsert} />
      </div>

      {items.length === 0 ? (
        <EmptyState icon={Package} title={t("inv.none")} description={t("shop.itemsHint")} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("shop.item")}</TableHead>
                <TableHead>{t("common.type")}</TableHead>
                <TableHead>{t("magic.rarity")}</TableHead>
                <TableHead className="text-right">{t("shop.price")}</TableHead>
                <TableHead className="text-right">{t("shop.qty")}</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.id} data-record={`shop_item-${item.id}`}>
                  <TableCell>
                    <p className="font-medium">{item.name}</p>
                    {item.description ? <p className="text-xs text-muted-foreground">{item.description}</p> : null}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{item.itemType ? term(t, "item", item.itemType) : "-"}</TableCell>
                  <TableCell className={cn("capitalize", rarityClasses(item.rarity))}>{term(t, "rarity", item.rarity)}</TableCell>
                  <TableCell className="text-right">{item.price || "-"}</TableCell>
                  <TableCell className="text-right tabular-nums">{item.quantity}</TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <ItemDialog shopId={shopId} item={item} onSaved={upsert} trigger={
                        <Button size="icon" variant="ghost" className="size-8" aria-label={t("common.editNamed", { name: item.name })}><Pencil className="size-4" /></Button>
                      } />
                      <DeleteIconButton kind="item" onConfirm={() => remove(item.id)} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function ItemDialog({
  shopId,
  item,
  onSaved,
  trigger,
}: {
  shopId: number;
  item?: ShopItem;
  onSaved: (i: ShopItem) => void;
  trigger?: React.ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [form, setForm] = useState({
    name: item?.name ?? "",
    description: item?.description ?? "",
    price: item?.price ?? "",
    quantity: item?.quantity ?? 1,
    itemType: item?.itemType ?? "",
    rarity: item?.rarity ?? "common",
  });

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function save() {
    if (!form.name.trim()) {
      toast.error(t("inv.nameRequired"));
      return;
    }
    setPending(true);
    try {
      const saved = item
        ? await api.patch<ShopItem>(`/api/shop-items/${item.id}`, form)
        : await api.post<ShopItem>("/api/shop-items", { ...form, shopId });
      toast.success(t("inv.saved"));
      onSaved(saved);
      setOpen(false);
      if (!item) setForm({ name: "", description: "", price: "", quantity: 1, itemType: "", rarity: "common" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("npc.saveFailed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? <Button><Plus className="size-4" /> {t("inv.addButton")}</Button>}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{item ? t("inv.edit") : t("inv.addTitle")}</DialogTitle></DialogHeader>
        <div className="space-y-3 py-2">
          <Field label={t("common.name")} required>
            <Input value={form.name} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <Field label={t("common.description")}>
            <Textarea value={form.description} onChange={(e) => set("description", e.target.value)} rows={2} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("common.type")}>
              <Input value={form.itemType} onChange={(e) => set("itemType", e.target.value)} placeholder={t("shop.typePlaceholder")} />
            </Field>
            <Field label={t("magic.rarity")}>
              <Select value={form.rarity} onValueChange={(v) => set("rarity", v)}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ITEM_RARITIES.map((r) => <SelectItem key={r} value={r} className="capitalize">{term(t, "rarity", r)}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("shop.price")}>
              <Input value={form.price} onChange={(e) => set("price", e.target.value)} placeholder={t("shop.pricePlaceholder")} />
            </Field>
            <Field label={t("inv.quantity")}>
              <Input type="number" min={0} value={form.quantity} onChange={(e) => set("quantity", Number(e.target.value || 0))} />
            </Field>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>{t("action.cancel")}</Button>
          <Button onClick={save} disabled={pending}>{pending ? t("common.saving") : t("action.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
