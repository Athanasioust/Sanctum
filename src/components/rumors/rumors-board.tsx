"use client";

import { useState } from "react";
import { Plus, MessageCircleQuestion, Check, Pencil, Trash2 } from "lucide-react";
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
import {
  BulkToolbar,
  SelectOverlay,
  useBulkDelete,
  useBulkSelection,
} from "@/components/shared/bulk-select";
import type { Rumor, Npc, Location } from "@/db/schema";
import { useT } from "@/components/i18n/i18n-provider";

type FormState = {
  text: string;
  source: string;
  sourceNpcId: string;
  sourceLocationId: string;
};

const BLANK: FormState = { text: "", source: "", sourceNpcId: "", sourceLocationId: "" };

function RumorDialog({
  campaignId,
  npcs,
  locations,
  initial,
  rumorId,
  onSaved,
  trigger,
}: {
  campaignId: number;
  npcs: Pick<Npc, "id" | "name">[];
  locations: Pick<Location, "id" | "name">[];
  initial?: FormState;
  rumorId?: number;
  onSaved: (r: Rumor) => void;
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
    if (!form.text.trim()) { toast.error(t("rumor.textRequired")); return; }
    setSaving(true);
    try {
      const payload = {
        campaignId,
        text: form.text.trim(),
        source: form.source,
        sourceNpcId: form.sourceNpcId ? parseInt(form.sourceNpcId, 10) : null,
        sourceLocationId: form.sourceLocationId ? parseInt(form.sourceLocationId, 10) : null,
      };
      const saved: Rumor = rumorId
        ? await api.patch(`/api/rumors/${rumorId}`, payload)
        : await api.post("/api/rumors", payload);
      onSaved(saved);
      toast.success(rumorId ? t("rumor.updated") : t("rumor.added"));
      setOpen(false);
      if (!rumorId) setForm(BLANK);
    } catch {
      toast.error(t("rumor.saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{rumorId ? t("rumor.edit") : t("rumor.new")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <Field label={t("atlas.link.rumor")} required>
            <Textarea
              value={form.text}
              onChange={(e) => set("text", e.target.value)}
              rows={3}
              placeholder={t("rumor.placeholder")}
            />
          </Field>
          <Field label={t("rumor.sourceFree")}>
            <Input value={form.source} onChange={(e) => set("source", e.target.value)} placeholder={t("rumor.sourcePlaceholder")} />
          </Field>
          {npcs.length > 0 && (
            <Field label={t("rel.source")}>
              <Select value={form.sourceNpcId} onValueChange={(v) => set("sourceNpcId", v)}>
                <SelectTrigger><SelectValue placeholder={t("common.none")} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">{t("common.none")}</SelectItem>
                  {npcs.map((n) => <SelectItem key={n.id} value={String(n.id)}>{n.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          )}
          {locations.length > 0 && (
            <Field label={t("rumor.sourceLocation")}>
              <Select value={form.sourceLocationId} onValueChange={(v) => set("sourceLocationId", v)}>
                <SelectTrigger><SelectValue placeholder={t("common.none")} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">{t("common.none")}</SelectItem>
                  {locations.map((l) => <SelectItem key={l.id} value={String(l.id)}>{l.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>{t("action.cancel")}</Button>
          <Button onClick={save} disabled={saving}>{saving ? t("common.saving") : t("action.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RumorsBoard({
  campaignId,
  initialRumors,
  npcs,
  locations,
}: {
  campaignId: number;
  initialRumors: Rumor[];
  npcs: Pick<Npc, "id" | "name">[];
  locations: Pick<Location, "id" | "name">[];
}) {
  const t = useT();
  const [rumors, setRumors] = useState<Rumor[]>(initialRumors);
  const [hideFollowedUp, setHideFollowedUp] = useState(false);

  function upsert(r: Rumor) {
    setRumors((prev) => {
      const exists = prev.some((x) => x.id === r.id);
      return exists ? prev.map((x) => (x.id === r.id ? r : x)) : [r, ...prev];
    });
  }

  async function toggleFollowedUp(rumor: Rumor) {
    try {
      const saved: Rumor = await api.patch(`/api/rumors/${rumor.id}`, {
        isFollowedUp: !rumor.isFollowedUp,
      });
      upsert(saved);
    } catch {
      toast.error(t("rumor.updateFailed"));
    }
  }

  async function remove(rumor: Rumor) {
    if (!confirm(t("rumor.deleteConfirm"))) return;
    try {
      await api.delete(`/api/rumors/${rumor.id}`);
      setRumors((prev) => prev.filter((x) => x.id !== rumor.id));
      toast.success(t("rumor.deleted"));
    } catch {
      toast.error(t("rumor.deleteFailed"));
    }
  }

  const visible = rumors.filter((r) => !hideFollowedUp || !r.isFollowedUp);
  const selection = useBulkSelection(visible.map((r) => r.id));
  const deleteMany = useBulkDelete<Rumor>({
    entity: "rumors",
    campaignId,
    onDeleted: (ids) => setRumors((prev) => prev.filter((x) => !ids.includes(x.id))),
    onRestored: (rows) => setRumors((prev) => [...rows, ...prev]),
  });

  const npcMap = Object.fromEntries(npcs.map((n) => [n.id, n.name]));
  const locationMap = Object.fromEntries(locations.map((l) => [l.id, l.name]));

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={hideFollowedUp}
            onChange={(e) => setHideFollowedUp(e.target.checked)}
            className="rounded"
          />
          {t("rumor.hideFollowed")}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <BulkToolbar selection={selection} total={visible.length} onDelete={deleteMany} />
          <RumorDialog
            campaignId={campaignId}
            npcs={npcs}
            locations={locations}
            onSaved={upsert}
            trigger={
              <Button data-create-trigger size="sm">
                <Plus className="size-4" /> {t("rumor.addButton")}
              </Button>
            }
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={MessageCircleQuestion}
          title={t("rumor.none")}
          description={t("rumor.noneHint")}
        />
      ) : (
        <ul className="space-y-3">
          {visible.map((rumor) => {
            const sourceNpc = rumor.sourceNpcId ? npcMap[rumor.sourceNpcId] : null;
            const sourceLoc = rumor.sourceLocationId ? locationMap[rumor.sourceLocationId] : null;
            return (
              <li
                key={rumor.id}
                data-record={`rumor-${rumor.id}`}
                className={`relative rounded-xl border bg-card p-4 transition-colors ${
                  rumor.isFollowedUp ? "border-border opacity-60" : "border-border"
                }`}
              >
                <SelectOverlay selection={selection} id={rumor.id} label={rumor.text.slice(0, 60)} />
                <div className="flex items-start gap-3">
                  <button
                    onClick={() => toggleFollowedUp(rumor)}
                    title={rumor.isFollowedUp ? t("rumor.markOpen") : t("rumor.markFollowed")}
                    aria-label={rumor.isFollowedUp ? t("rumor.markOpen") : t("rumor.markFollowed")}
                    className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                      rumor.isFollowedUp
                        ? "border-green-500 bg-green-500/20 text-green-400"
                        : "border-border hover:border-primary"
                    }`}
                  >
                    {rumor.isFollowedUp && <Check className="size-3" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm ${rumor.isFollowedUp ? "line-through text-muted-foreground" : ""}`}>
                      {rumor.text}
                    </p>
                    {(rumor.source || sourceNpc || sourceLoc) && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t("rumor.source", {
                          sources: [rumor.source, sourceNpc && t("rumor.sourceNpc", { name: sourceNpc }), sourceLoc && t("rumor.sourcePlace", { name: sourceLoc })]
                          .filter(Boolean)
                          .join(" · "),
                        })}
                      </p>
                    )}
                    {rumor.isFollowedUp && (
                      <Badge className="mt-1 bg-green-500/15 text-green-400 border-green-500/20 text-xs">
                        {t("rumor.followedUp")}
                      </Badge>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <RumorDialog
                      campaignId={campaignId}
                      npcs={npcs}
                      locations={locations}
                      initial={{
                        text: rumor.text,
                        source: rumor.source,
                        sourceNpcId: rumor.sourceNpcId ? String(rumor.sourceNpcId) : "",
                        sourceLocationId: rumor.sourceLocationId ? String(rumor.sourceLocationId) : "",
                      }}
                      rumorId={rumor.id}
                      onSaved={upsert}
                      trigger={
                        <Button variant="ghost" size="icon" className="size-7" aria-label={t("rumor.editLabel")}>
                          <Pencil className="size-3.5" />
                        </Button>
                      }
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 text-danger hover:text-danger"
                      onClick={() => remove(rumor)}
                      aria-label={t("rumor.deleteLabel")}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
