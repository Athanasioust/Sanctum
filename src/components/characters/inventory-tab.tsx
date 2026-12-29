"use client";

import { useEffect, useState, useCallback } from "react";
import { Plus, Backpack, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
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
import { DeleteIconButton } from "@/components/shared/delete-icon-button";
import { api } from "@/lib/client";
import type { InventoryItem } from "@/db/schema";
import { useT } from "@/components/i18n/i18n-provider";
import { Rich } from "@/components/i18n/rich";

type OwnerType = "character" | "npc";

export function InventoryTab({
  ownerId,
  ownerType,
}: {
  ownerId: number;
  ownerType: OwnerType;
}) {
  const t = useT();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const data = await api.get<InventoryItem[]>(
      `/api/inventory?ownerId=${ownerId}&ownerType=${ownerType}`,
    );
    setItems(data);
    setLoading(false);
  }, [ownerId, ownerType]);

  useEffect(() => {
    let cancelled = false;
    api
      .get<InventoryItem[]>(`/api/inventory?ownerId=${ownerId}&ownerType=${ownerType}`)
      .then((data) => {
        if (cancelled) return;
        setItems(data);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ownerId, ownerType]);

  async function toggleEquipped(item: InventoryItem) {
    const isEquipped = !item.isEquipped;
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, isEquipped } : i)));
    try {
      await api.patch(`/api/inventory/${item.id}`, { isEquipped });
    } catch {
      toast.error(t("inv.updateFailed"));
      load();
    }
  }

  async function remove(id: number) {
    try {
      await api.delete(`/api/inventory/${id}`);
      setItems((prev) => prev.filter((i) => i.id !== id));
      toast.success(t("inv.removed"));
    } catch {
      toast.error(t("inv.removeFailed"));
    }
  }

  const totalWeight = items.reduce((sum, i) => sum + i.weight * i.quantity, 0);

  if (loading) {
    return <p className="py-8 text-center text-sm text-muted-foreground">{t("inv.loading")}</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          <Rich
            text={t("inv.totalWeight")}
            parts={{ weight: <span className="font-medium text-foreground">{t("inv.pounds", { weight: Math.round(totalWeight * 10) / 10 })}</span> }}
          />
        </p>
        <ItemDialog ownerId={ownerId} ownerType={ownerType} onSaved={load} />
      </div>

      {items.length === 0 ? (
        <EmptyState icon={Backpack} title={t("inv.none")} description={t("inv.noneHint")} />
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <div key={item.id} className="rounded-lg border border-border bg-card p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{item.name}</span>
                    {item.quantity !== 1 ? <Badge variant="secondary">×{item.quantity}</Badge> : null}
                    {item.isEquipped ? <Badge className="bg-primary/20 text-primary">{t("inv.equipped")}</Badge> : null}
                  </div>
                  {item.description ? (
                    <p className="mt-0.5 whitespace-pre-wrap text-sm text-muted-foreground">{item.description}</p>
                  ) : null}
                  {item.weight > 0 ? (
                    <p className="mt-0.5 text-xs text-muted-foreground">{t("inv.each", { weight: item.weight })}</p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                    <Checkbox checked={item.isEquipped} onCheckedChange={() => toggleEquipped(item)} />
                    {t("inv.equip")}
                  </label>
                  <ItemDialog ownerId={ownerId} ownerType={ownerType} onSaved={load} item={item} trigger={
                    <Button size="icon" variant="ghost" className="size-8" aria-label={t("inv.edit")}><Pencil className="size-4" /></Button>
                  } />
                  <DeleteIconButton kind="item" onConfirm={() => remove(item.id)} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ItemDialog({
  ownerId,
  ownerType,
  onSaved,
  item,
  trigger,
}: {
  ownerId: number;
  ownerType: OwnerType;
  onSaved: () => void;
  item?: InventoryItem;
  trigger?: React.ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [form, setForm] = useState({
    name: item?.name ?? "",
    quantity: item?.quantity ?? 1,
    weight: item?.weight ?? 0,
    description: item?.description ?? "",
    isEquipped: item?.isEquipped ?? false,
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
      if (item) await api.patch(`/api/inventory/${item.id}`, form);
      else await api.post("/api/inventory", { ...form, ownerId, ownerType });
      toast.success(t("inv.saved"));
      setOpen(false);
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("npc.saveFailed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button size="sm">
            <Plus className="size-4" /> {t("inv.addButton")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{item ? t("inv.edit") : t("inv.addTitle")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <Field label={t("common.name")} required>
            <Input value={form.name} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("inv.quantity")}>
              <Input type="number" min={0} value={form.quantity} onChange={(e) => set("quantity", Number(e.target.value || 0))} />
            </Field>
            <Field label={t("inv.weightEach")}>
              <Input type="number" min={0} step="0.1" value={form.weight} onChange={(e) => set("weight", Number(e.target.value || 0))} />
            </Field>
          </div>
          <Field label={t("common.description")}>
            <Textarea value={form.description} onChange={(e) => set("description", e.target.value)} rows={3} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={form.isEquipped} onCheckedChange={(c) => set("isEquipped", c === true)} />
            {t("inv.equipped")}
          </label>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>{t("action.cancel")}</Button>
          <Button onClick={save} disabled={pending}>{pending ? t("common.saving") : t("action.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
