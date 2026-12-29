"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, Store, Dices, Trash2, User, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { EntityActions } from "@/components/shared/entity-actions";
import { api } from "@/lib/client";
import { weightedPick } from "@/lib/dnd";
import type { Shop, RollTable, RollTableEntry } from "@/db/schema";
import { useT } from "@/components/i18n/i18n-provider";

type Option = { id: number; name: string };

export function ShopsLootClient({
  campaignId,
  initialShops,
  initialRollTables,
  locations,
  npcs,
}: {
  campaignId: number;
  initialShops: Shop[];
  initialRollTables: RollTable[];
  locations: Option[];
  npcs: Option[];
}) {
  const t = useT();
  const [shops, setShops] = useState(initialShops);
  const [tables, setTables] = useState(initialRollTables);

  return (
    <Tabs defaultValue="shops">
      <TabsList className="mb-5">
        <TabsTrigger value="shops">
          <Store className="size-4" /> {t("shop.tab")}
        </TabsTrigger>
        <TabsTrigger value="tables" data-focus-tab="roll_table">
          <Dices className="size-4" /> {t("shop.tablesTab")}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="shops">
        <div className="mb-4 flex justify-end">
          <ShopDialog campaignId={campaignId} locations={locations} npcs={npcs} onSaved={(s) => setShops((p) => [...p, s])} />
        </div>
        {shops.length === 0 ? (
          <EmptyState icon={Store} title={t("shop.none")} description={t("shop.noneHint")} />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shops.map((shop) => (
              <div key={shop.id} className="group relative rounded-xl border border-border bg-card transition-colors hover:border-primary/50">
                <Link href={`/campaign/${campaignId}/shops/${shop.id}`} className="block p-5">
                  <h3 className="font-heading text-lg font-semibold">{shop.name}</h3>
                  {shop.description ? <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{shop.description}</p> : null}
                  <div className="mt-3 flex flex-col gap-1 text-xs text-muted-foreground">
                    {shop.ownerNpcId ? (
                      <span className="flex items-center gap-1"><User className="size-3.5" /> {npcs.find((n) => n.id === shop.ownerNpcId)?.name ?? t("shop.owner")}</span>
                    ) : null}
                    {shop.locationId ? (
                      <span className="flex items-center gap-1"><MapPin className="size-3.5" /> {locations.find((l) => l.id === shop.locationId)?.name ?? t("atlas.link.location")}</span>
                    ) : null}
                  </div>
                </Link>
                <div className="absolute right-3 top-3 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                  <EntityActions deleteEndpoint={`/api/shops/${shop.id}`} kind="shop" />
                </div>
              </div>
            ))}
          </div>
        )}
      </TabsContent>

      <TabsContent value="tables">
        <div className="mb-4 flex justify-end">
          <RollTableDialog campaignId={campaignId} locations={locations} onSaved={(t) => setTables((p) => [...p, t])} />
        </div>
        {tables.length === 0 ? (
          <EmptyState icon={Dices} title={t("shop.noTables")} description={t("shop.noTablesHint")} />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {tables.map((table) => (
              <RollTableCard
                key={table.id}
                table={table}
                campaignId={campaignId}
                locations={locations}
                onUpdated={(t) => setTables((p) => p.map((x) => (x.id === t.id ? t : x)))}
                onDeleted={(id) => setTables((p) => p.filter((x) => x.id !== id))}
              />
            ))}
          </div>
        )}
      </TabsContent>
    </Tabs>
  );
}

function RollTableCard({
  table,
  campaignId,
  locations,
  onUpdated,
  onDeleted,
}: {
  table: RollTable;
  campaignId: number;
  locations: Option[];
  onUpdated: (t: RollTable) => void;
  onDeleted: (id: number) => void;
}) {
  const t = useT();
  const [result, setResult] = useState<string | null>(null);

  function roll() {
    if (table.entries.length === 0) {
      toast.error(t("shop.addEntriesFirst"));
      return;
    }
    const idx = weightedPick(table.entries.map((e) => e.weight));
    setResult(table.entries[idx].result);
  }

  return (
    <div data-record={`roll_table-${table.id}`} className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-heading text-lg font-semibold">{table.name}</h3>
          {table.description ? <p className="text-sm text-muted-foreground">{table.description}</p> : null}
          {table.locationId ? (
            <Link
              href={`/campaign/${campaignId}/world/${table.locationId}`}
              className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <MapPin className="size-3.5" />
              {locations.find((l) => l.id === table.locationId)?.name ?? t("atlas.link.location")}
            </Link>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          <RollTableDialog campaignId={campaignId} table={table} locations={locations} onSaved={onUpdated} trigger={<Button size="sm" variant="outline">{t("action.edit")}</Button>} />
          <EntityActions deleteEndpoint={`/api/roll-tables/${table.id}`} kind="rollTable" redirectTo={undefined} />
        </div>
      </div>

      <div className="mt-3">
        <Button onClick={roll} className="w-full">
          <Dices className="size-4" /> {t("dice.roll")}
        </Button>
        {result ? (
          <div className="mt-3 rounded-lg border border-primary/40 bg-primary/10 p-3 text-center">
            <p className="text-xs text-muted-foreground">{t("shop.result")}</p>
            <p className="font-medium">{result}</p>
          </div>
        ) : null}
      </div>

      {table.entries.length > 0 ? (
        <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
          {table.entries.map((e, i) => (
            <li key={i} className="flex items-center justify-between">
              <span>{e.result}</span>
              <span className="text-xs">w{e.weight}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ShopDialog({
  campaignId,
  locations,
  npcs,
  onSaved,
}: {
  campaignId: number;
  locations: Option[];
  npcs: Option[];
  onSaved: (s: Shop) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", locationId: "none", ownerNpcId: "none", notes: "" });

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function save() {
    if (!form.name.trim()) {
      toast.error(t("shop.nameRequired"));
      return;
    }
    setPending(true);
    try {
      const saved = await api.post<Shop>("/api/shops", {
        campaignId,
        name: form.name,
        description: form.description,
        notes: form.notes,
        locationId: form.locationId === "none" ? null : Number(form.locationId),
        ownerNpcId: form.ownerNpcId === "none" ? null : Number(form.ownerNpcId),
      });
      toast.success(t("shop.created"));
      onSaved(saved);
      setOpen(false);
      setForm({ name: "", description: "", locationId: "none", ownerNpcId: "none", notes: "" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("npc.saveFailed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><Plus className="size-4" /> {t("shop.newButton")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("shop.new")}</DialogTitle></DialogHeader>
        <div className="space-y-3 py-2">
          <Field label={t("common.name")} required>
            <Input value={form.name} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <Field label={t("common.description")}>
            <Textarea value={form.description} onChange={(e) => set("description", e.target.value)} rows={2} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("atlas.link.location")}>
              <Select value={form.locationId} onValueChange={(v) => set("locationId", v)}>
                <SelectTrigger className="w-full"><SelectValue placeholder="-" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("common.none")}</SelectItem>
                  {locations.map((l) => <SelectItem key={l.id} value={String(l.id)}>{l.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("shop.ownerNpc")}>
              <Select value={form.ownerNpcId} onValueChange={(v) => set("ownerNpcId", v)}>
                <SelectTrigger className="w-full"><SelectValue placeholder="-" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("common.none")}</SelectItem>
                  {npcs.map((n) => <SelectItem key={n.id} value={String(n.id)}>{n.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label={t("common.notes")}>
            <Textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={2} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>{t("action.cancel")}</Button>
          <Button onClick={save} disabled={pending}>{pending ? t("common.saving") : t("action.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RollTableDialog({
  campaignId,
  table,
  locations,
  onSaved,
  trigger,
}: {
  campaignId: number;
  table?: RollTable;
  locations: Option[];
  onSaved: (t: RollTable) => void;
  trigger?: React.ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [name, setName] = useState(table?.name ?? "");
  const [description, setDescription] = useState(table?.description ?? "");
  const [entries, setEntries] = useState<RollTableEntry[]>(table?.entries ?? []);
  const [locationId, setLocationId] = useState<number | null>(table?.locationId ?? null);

  function updateEntry(i: number, patch: Partial<RollTableEntry>) {
    setEntries((prev) => prev.map((e, idx) => (idx === i ? { ...e, ...patch } : e)));
  }

  async function save() {
    if (!name.trim()) {
      toast.error(t("shop.tableNameRequired"));
      return;
    }
    setPending(true);
    const payload = {
      campaignId,
      name,
      description,
      entries: entries.filter((e) => e.result.trim()),
      locationId,
    };
    try {
      const saved = table
        ? await api.patch<RollTable>(`/api/roll-tables/${table.id}`, payload)
        : await api.post<RollTable>("/api/roll-tables", payload);
      toast.success(table ? t("shop.tableSaved") : t("shop.tableCreated"));
      onSaved(saved);
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("npc.saveFailed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? <Button><Plus className="size-4" /> {t("shop.newTableButton")}</Button>}
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{table ? t("shop.editTable") : t("shop.newTable")}</DialogTitle></DialogHeader>
        <div className="space-y-3 py-2">
          <Field label={t("common.name")} required>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={t("common.description")}>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          {locations.length > 0 ? (
            <Field
              label={t("shop.randomFor")}
              hint={t("shop.randomForHint")}
            >
              <Select
                value={locationId ? String(locationId) : "none"}
                onValueChange={(v) => setLocationId(v === "none" ? null : Number(v))}
              >
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("shop.noLocation")}</SelectItem>
                  {locations.map((l) => (
                    <SelectItem key={l.id} value={String(l.id)}>{l.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}
          <div>
            <p className="mb-2 text-sm font-medium">{t("gen.custom.count")}</p>
            <div className="space-y-2">
              {entries.map((e, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={0}
                    value={e.weight}
                    onChange={(ev) => updateEntry(i, { weight: Number(ev.target.value || 0) })}
                    className="w-20"
                    aria-label={t("shop.weight")}
                  />
                  <Input
                    value={e.result}
                    onChange={(ev) => updateEntry(i, { result: ev.target.value })}
                    placeholder={t("shop.result")}
                  />
                  <Button size="icon" variant="ghost" className="text-muted-foreground hover:text-danger" onClick={() => setEntries((p) => p.filter((_, idx) => idx !== i))} aria-label={t("shop.removeEntry")}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => setEntries((p) => [...p, { weight: 1, result: "" }])}>
                <Plus className="size-4" /> {t("common.addEntry")}
              </Button>
            </div>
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
