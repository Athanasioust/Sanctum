"use client";

import Link from "next/link";
import { useState } from "react";
import { Network, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { api } from "@/lib/client";
import type { NpcRelationship, Npc } from "@/db/schema";
import { useT } from "@/components/i18n/i18n-provider";
import { term } from "@/lib/i18n/terms";
import { Rich } from "@/components/i18n/rich";

const RELATIONSHIP_TYPES = [
  "ally", "enemy", "rival", "mentor", "student", "family",
  "lover", "employer", "employee", "neutral", "informant", "other",
] as const;

const EDGE_COLORS: Record<string, string> = {
  ally: "#22c55e", enemy: "#ef4444", rival: "#f97316", family: "#a855f7",
  lover: "#ec4899", mentor: "#3b82f6", student: "#06b6d4", employer: "#eab308",
  employee: "#84cc16", informant: "#8b5cf6", neutral: "#6b7280", other: "#6b7280",
};

type FormState = {
  targetNpcId: string;
  relationshipType: string;
  description: string;
};

const BLANK: FormState = { targetNpcId: "", relationshipType: "ally", description: "" };

function AddRelationshipDialog({
  campaignId,
  sourceNpcId,
  npcs,
  onSaved,
}: {
  campaignId: number;
  sourceNpcId: number;
  npcs: Pick<Npc, "id" | "name">[];
  onSaved: (r: NpcRelationship) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(BLANK);
  const [saving, setSaving] = useState(false);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function save() {
    if (!form.targetNpcId) { toast.error(t("rel.targetRequired")); return; }
    if (Number(form.targetNpcId) === sourceNpcId) { toast.error(t("rel.mustDiffer")); return; }
    setSaving(true);
    try {
      const saved: NpcRelationship = await api.post("/api/npc-relationships", {
        campaignId,
        sourceNpcId,
        targetNpcId: parseInt(form.targetNpcId, 10),
        relationshipType: form.relationshipType,
        description: form.description,
      });
      onSaved(saved);
      toast.success(t("rel.added"));
      setOpen(false);
      setForm(BLANK);
    } catch {
      toast.error(t("rel.saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  const others = npcs.filter((n) => n.id !== sourceNpcId);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Plus className="size-4" /> {t("rel.add")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("rel.add")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <Field label={t("rel.type")}>
            <Select value={form.relationshipType} onValueChange={(v) => set("relationshipType", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {RELATIONSHIP_TYPES.map((r) => (
                  <SelectItem key={r} value={r} className="capitalize">{term(t, "relation", r)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("rel.withNpc")} required>
            <Select value={form.targetNpcId} onValueChange={(v) => set("targetNpcId", v)}>
              <SelectTrigger><SelectValue placeholder={t("rel.selectNpc")} /></SelectTrigger>
              <SelectContent>
                {others.map((n) => <SelectItem key={n.id} value={String(n.id)}>{n.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("common.description")}>
            <Input value={form.description} onChange={(e) => set("description", e.target.value)} placeholder={t("rel.brief")} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>{t("action.cancel")}</Button>
          <Button onClick={save} disabled={saving}>{saving ? t("common.saving") : t("action.add")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function NpcRelationshipsSection({
  npcId,
  campaignId,
  npcs,
  initialRelationships,
}: {
  npcId: number;
  campaignId: number;
  npcs: Pick<Npc, "id" | "name">[];
  initialRelationships: NpcRelationship[];
}) {
  const t = useT();
  const [relationships, setRelationships] = useState<NpcRelationship[]>(initialRelationships);

  const npcMap = Object.fromEntries(npcs.map((n) => [n.id, n.name]));

  async function remove(rel: NpcRelationship) {
    if (!confirm(t("rel.deleteConfirm"))) return;
    try {
      await api.delete(`/api/npc-relationships/${rel.id}`);
      setRelationships((prev) => prev.filter((x) => x.id !== rel.id));
      toast.success(t("rel.removed"));
    } catch {
      toast.error(t("rel.deleteFailed"));
    }
  }

  return (
    <div className="mt-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-heading font-semibold">
          <Network className="size-4 text-primary" /> {t("rel.title")}
        </h2>
        <div className="flex items-center gap-2">
          <AddRelationshipDialog
            campaignId={campaignId}
            sourceNpcId={npcId}
            npcs={npcs}
            onSaved={(r) => setRelationships((prev) => [...prev, r])}
          />
          <Button size="sm" variant="ghost" asChild>
            <Link href={`/campaign/${campaignId}/npcs?tab=relations`}>{t("common.viewAllArrow")}</Link>
          </Button>
        </div>
      </div>

      {relationships.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border py-6 text-center text-sm text-muted-foreground">
          {t("rel.none")}
        </p>
      ) : (
        <ul className="space-y-2">
          {relationships.map((rel) => {
            const isSource = rel.sourceNpcId === npcId;
            const otherId = isSource ? rel.targetNpcId : rel.sourceNpcId;
            const otherName = npcMap[otherId] ?? t("faction.npcFallback", { id: otherId });
            const color = EDGE_COLORS[rel.relationshipType] ?? EDGE_COLORS.other;
            return (
              <li key={rel.id} className="flex items-start gap-3 rounded-xl border border-border bg-card p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    <Rich
                      text={t("rel.ofTo")}
                      parts={{
                        type: (
                          <span className="font-semibold capitalize" style={{ color }}>
                            {term(t, "relation", rel.relationshipType)}
                          </span>
                        ),
                        name: (
                          <Link
                            href={`/campaign/${campaignId}/npcs/${otherId}`}
                            className="font-medium hover:text-primary hover:underline"
                          >
                            {otherName}
                          </Link>
                        ),
                      }}
                    />
                  </p>
                  {rel.description && (
                    <p className="mt-0.5 text-xs text-muted-foreground">{rel.description}</p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-danger hover:text-danger"
                  onClick={() => remove(rel)}
                  aria-label={t("rel.delete")}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
