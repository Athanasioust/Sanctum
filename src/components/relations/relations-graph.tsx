"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { Plus, Network, Pencil, Trash2 } from "lucide-react";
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
import { EmptyState } from "@/components/shared/empty-state";
import { api } from "@/lib/client";
import type { NpcRelationship, Npc } from "@/db/schema";
import { useT } from "@/components/i18n/i18n-provider";
import { term } from "@/lib/i18n/terms";
import { compareText } from "@/lib/text/sort";

const RELATIONSHIP_TYPES = [
  "ally",
  "enemy",
  "rival",
  "mentor",
  "student",
  "family",
  "lover",
  "employer",
  "employee",
  "neutral",
  "informant",
  "other",
] as const;

const EDGE_COLORS: Record<string, string> = {
  ally: "#22c55e",
  enemy: "#ef4444",
  rival: "#f97316",
  family: "#a855f7",
  lover: "#ec4899",
  mentor: "#3b82f6",
  student: "#06b6d4",
  employer: "#eab308",
  employee: "#84cc16",
  informant: "#8b5cf6",
  neutral: "#6b7280",
  other: "#6b7280",
};

type FormState = {
  sourceNpcId: string;
  targetNpcId: string;
  relationshipType: string;
  description: string;
};

const BLANK: FormState = { sourceNpcId: "", targetNpcId: "", relationshipType: "ally", description: "" };

function RelationshipDialog({
  campaignId,
  npcs,
  initial,
  relId,
  onSaved,
  trigger,
}: {
  campaignId: number;
  npcs: Pick<Npc, "id" | "name">[];
  initial?: FormState;
  relId?: number;
  onSaved: (r: NpcRelationship) => void;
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
    if (!form.sourceNpcId || !form.targetNpcId) { toast.error(t("rel.bothRequired")); return; }
    if (form.sourceNpcId === form.targetNpcId) { toast.error(t("rel.mustDiffer")); return; }
    setSaving(true);
    try {
      const payload = {
        campaignId,
        sourceNpcId: parseInt(form.sourceNpcId, 10),
        targetNpcId: parseInt(form.targetNpcId, 10),
        relationshipType: form.relationshipType,
        description: form.description,
      };
      const saved: NpcRelationship = relId
        ? await api.patch(`/api/npc-relationships/${relId}`, payload)
        : await api.post("/api/npc-relationships", payload);
      onSaved(saved);
      toast.success(relId ? t("rel.updated") : t("rel.added"));
      setOpen(false);
      if (!relId) setForm(BLANK);
    } catch {
      toast.error(t("rel.saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{relId ? t("rel.editTitle") : t("rel.add")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <Field label={t("rel.source")} required>
            <Select value={form.sourceNpcId} onValueChange={(v) => set("sourceNpcId", v)}>
              <SelectTrigger><SelectValue placeholder={t("rel.selectNpc")} /></SelectTrigger>
              <SelectContent>
                {npcs.map((n) => <SelectItem key={n.id} value={String(n.id)}>{n.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("rel.type")}>
            <Select value={form.relationshipType} onValueChange={(v) => set("relationshipType", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {RELATIONSHIP_TYPES.map((r) => <SelectItem key={r} value={r} className="capitalize">{term(t, "relation", r)}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("rel.target")} required>
            <Select value={form.targetNpcId} onValueChange={(v) => set("targetNpcId", v)}>
              <SelectTrigger><SelectValue placeholder={t("rel.selectNpc")} /></SelectTrigger>
              <SelectContent>
                {npcs.map((n) => <SelectItem key={n.id} value={String(n.id)}>{n.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("common.description")}>
            <Input value={form.description} onChange={(e) => set("description", e.target.value)} placeholder={t("rel.descriptionPlaceholder")} />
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

type NodeData = {
  id: number;
  name: string;
  x: number;
  y: number;
  /** Unit vector pointing away from the graph's centre — where the label goes. */
  ux: number;
  uy: number;
};

/** Live width of an element, so the graph can be laid out for the space it has. */
function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => {
      setWidth(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return [ref, width] as const;
}

/** "Sildar Hallwinter" → "SH", "Klarg" → "KL" — fits inside a node dot. */
function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function truncate(name: string, max: number) {
  return name.length > max ? name.slice(0, max - 1) + "…" : name;
}

const NODE_R = 20;
/** Room reserved around the ring for the labels that sit outside the nodes. */
const LABEL_MARGIN_X = 92;
const LABEL_MARGIN_Y = 46;

function RelationGraph({
  npcs,
  relationships,
}: {
  npcs: Pick<Npc, "id" | "name">[];
  relationships: NpcRelationship[];
}) {
  const t = useT();
  const [hovered, setHovered] = useState<number | null>(null);
  const [wrapRef, measured] = useElementWidth<HTMLDivElement>();

  // Falls back to a sensible width for the first paint (and for SSR), then
  // re-lays out against the real container size.
  const W = Math.max(320, Math.round(measured || 760));
  const H = Math.max(340, Math.min(680, Math.round(W * 0.66)));
  const CX = W / 2;
  const CY = H / 2;
  const R = Math.max(70, Math.min(CX - LABEL_MARGIN_X, CY - LABEL_MARGIN_Y));

  // Only include NPCs that appear in at least one relationship
  const involvedIds = useMemo(() => {
    const ids = new Set<number>();
    for (const rel of relationships) {
      ids.add(rel.sourceNpcId);
      ids.add(rel.targetNpcId);
    }
    return ids;
  }, [relationships]);

  const nodes: NodeData[] = useMemo(() => {
    const visible = npcs.filter((n) => involvedIds.has(n.id));
    if (visible.length === 0) return [];
    if (visible.length === 1) {
      const [only] = visible;
      return [{ id: only.id, name: only.name, x: CX, y: CY, ux: 0, uy: 1 }];
    }
    return visible.map((npc, i) => {
      const angle = (2 * Math.PI * i) / visible.length - Math.PI / 2;
      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      return { id: npc.id, name: npc.name, x: CX + R * ux, y: CY + R * uy, ux, uy };
    });
  }, [npcs, involvedIds, CX, CY, R]);

  const nodeMap = useMemo(
    () => Object.fromEntries(nodes.map((n) => [n.id, n])),
    [nodes],
  );

  // Two NPCs can be linked more than once (A→B "rival" and B→A "employer").
  // Fan those edges out along the pair's normal so none hide behind another.
  const edges = useMemo(() => {
    const seen = new Map<string, number>();
    const total = new Map<string, number>();
    for (const rel of relationships) {
      const key = [rel.sourceNpcId, rel.targetNpcId].sort((a, b) => a - b).join("-");
      total.set(key, (total.get(key) ?? 0) + 1);
    }
    return relationships.flatMap((rel) => {
      const src = nodeMap[rel.sourceNpcId];
      const tgt = nodeMap[rel.targetNpcId];
      if (!src || !tgt) return [];
      const key = [rel.sourceNpcId, rel.targetNpcId].sort((a, b) => a - b).join("-");
      const index = seen.get(key) ?? 0;
      seen.set(key, index + 1);

      // Measure the normal along a canonical low-id → high-id direction. Taking
      // it from src → tgt instead would flip it for a reciprocal pair (A→B and
      // B→A), cancelling out the flip in `spread` and stacking both curves on
      // exactly the same path.
      const [a, b] =
        rel.sourceNpcId <= rel.targetNpcId ? [src, tgt] : [tgt, src];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const spread = (index - ((total.get(key) ?? 1) - 1) / 2) * 30;
      // Control point: the midpoint pushed along the pair's normal.
      const cx = (src.x + tgt.x) / 2 + (-dy / len) * spread;
      const cy = (src.y + tgt.y) / 2 + (dx / len) * spread;
      // Midpoint of the quadratic curve, where the type label sits.
      const lx = (src.x + 2 * cx + tgt.x) / 4;
      const ly = (src.y + 2 * cy + tgt.y) / 4;

      return [{ rel, src, tgt, cx, cy, lx, ly }];
    });
  }, [relationships, nodeMap]);

  const usedTypes = useMemo(() => {
    const set = new Set(relationships.map((r) => r.relationshipType));
    return [...set].sort(compareText(t.locale));
  }, [relationships, t.locale]);

  // Edge labels are noise on a busy graph — show them all while the graph is
  // small, otherwise only for the NPC being hovered.
  const showAllLabels = edges.length <= 8;

  if (nodes.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
        {t("rel.graphEmpty")}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div ref={wrapRef} className="w-full">
        <svg
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full rounded-xl border border-border bg-card/50"
          onMouseLeave={() => setHovered(null)}
        >
          {/* Edges */}
          {edges.map(({ rel, src, tgt, cx, cy, lx, ly }) => {
            const color = EDGE_COLORS[rel.relationshipType] ?? EDGE_COLORS.other;
            const touchesHovered =
              hovered === rel.sourceNpcId || hovered === rel.targetNpcId;
            const dimmed = hovered !== null && !touchesHovered;
            return (
              <g key={rel.id} className="pointer-events-none">
                <path
                  d={`M ${src.x} ${src.y} Q ${cx} ${cy} ${tgt.x} ${tgt.y}`}
                  fill="none"
                  stroke={color}
                  strokeWidth={touchesHovered ? 3 : 1.75}
                  strokeOpacity={dimmed ? 0.15 : touchesHovered ? 1 : 0.6}
                  strokeLinecap="round"
                />
                {showAllLabels || touchesHovered ? (
                  <text
                    x={lx}
                    y={ly - 5}
                    textAnchor="middle"
                    fontSize={10}
                    fontWeight={600}
                    fill={color}
                    fillOpacity={dimmed ? 0.2 : 1}
                    stroke="var(--card)"
                    strokeWidth={3}
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    className="select-none capitalize"
                  >
                    {term(t, "relation", rel.relationshipType)}
                  </text>
                ) : null}
              </g>
            );
          })}

          {/* Nodes */}
          {nodes.map((node) => {
            const isHovered = hovered === node.id;
            const dimmed = hovered !== null && !isHovered;
            const labelX = node.x + node.ux * (NODE_R + 12);
            const labelY = node.y + node.uy * (NODE_R + 12) + 4;
            // Push the label off to whichever side of the ring the node is on,
            // so it never lands on top of the dot or the edges.
            const anchor =
              Math.abs(node.ux) < 0.35 ? "middle" : node.ux > 0 ? "start" : "end";
            return (
              <g
                key={node.id}
                onMouseEnter={() => setHovered(node.id)}
                onFocus={() => setHovered(node.id)}
                onBlur={() => setHovered(null)}
                tabIndex={0}
                className="cursor-pointer outline-none"
                opacity={dimmed ? 0.45 : 1}
              >
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={isHovered ? NODE_R + 3 : NODE_R}
                  fill={isHovered ? "var(--primary)" : "var(--secondary)"}
                  stroke={isHovered ? "var(--primary)" : "var(--border)"}
                  strokeWidth={2}
                />
                <text
                  x={node.x}
                  y={node.y + 4}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={700}
                  fill={isHovered ? "var(--primary-foreground)" : "var(--foreground)"}
                  className="pointer-events-none select-none"
                >
                  {initials(node.name)}
                </text>
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor={anchor}
                  fontSize={12}
                  fontWeight={isHovered ? 700 : 500}
                  fill={isHovered ? "var(--primary)" : "var(--foreground)"}
                  stroke="var(--card)"
                  strokeWidth={3.5}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                  className="pointer-events-none select-none"
                >
                  {truncate(node.name, 18)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend — only the types actually in play */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {usedTypes.map((type) => (
          <span key={type} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className="size-2.5 rounded-full"
              style={{ backgroundColor: EDGE_COLORS[type] ?? EDGE_COLORS.other }}
            />
            <span className="capitalize">{term(t, "relation", type)}</span>
          </span>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {t("rel.graphHint")}
      </p>
    </div>
  );
}

export function RelationsGraph({
  campaignId,
  initialRelationships,
  npcs,
}: {
  campaignId: number;
  initialRelationships: NpcRelationship[];
  npcs: Pick<Npc, "id" | "name">[];
}) {
  const t = useT();
  const [relationships, setRelationships] = useState<NpcRelationship[]>(initialRelationships);
  const [view, setView] = useState<"graph" | "list">("graph");

  function upsert(r: NpcRelationship) {
    setRelationships((prev) => {
      const exists = prev.some((x) => x.id === r.id);
      return exists ? prev.map((x) => (x.id === r.id ? r : x)) : [r, ...prev];
    });
  }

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

  const npcMap = Object.fromEntries(npcs.map((n) => [n.id, n.name]));

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          <button
            onClick={() => setView("graph")}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              view === "graph"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:border-primary/50"
            }`}
          >
            {t("rel.graph")}
          </button>
          <button
            onClick={() => setView("list")}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              view === "list"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:border-primary/50"
            }`}
          >
            {t("rel.listTab")}
          </button>
        </div>
        <RelationshipDialog
          campaignId={campaignId}
          npcs={npcs}
          onSaved={upsert}
          trigger={
            <Button size="sm">
              <Plus className="size-4" /> {t("rel.add")}
            </Button>
          }
        />
      </div>

      {relationships.length === 0 ? (
        <EmptyState
          icon={Network}
          title={t("rel.noneYet")}
          description={t("rel.noneYetHint")}
        />
      ) : view === "graph" ? (
        <RelationGraph npcs={npcs} relationships={relationships} />
      ) : (
        <ul className="space-y-2">
          {relationships.map((rel) => (
            <li key={rel.id} className="flex items-start gap-3 rounded-xl border border-border bg-card p-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  <span className="text-foreground">{npcMap[rel.sourceNpcId] ?? t("faction.npcFallback", { id: rel.sourceNpcId })}</span>
                  <span className="mx-2 text-muted-foreground">→</span>
                  <span
                    className="capitalize font-semibold"
                    style={{ color: EDGE_COLORS[rel.relationshipType] ?? EDGE_COLORS.other }}
                  >
                    {term(t, "relation", rel.relationshipType)}
                  </span>
                  <span className="mx-2 text-muted-foreground">→</span>
                  <span className="text-foreground">{npcMap[rel.targetNpcId] ?? t("faction.npcFallback", { id: rel.targetNpcId })}</span>
                </p>
                {rel.description && (
                  <p className="mt-0.5 text-xs text-muted-foreground">{rel.description}</p>
                )}
              </div>
              <div className="flex shrink-0 gap-1">
                <RelationshipDialog
                  campaignId={campaignId}
                  npcs={npcs}
                  initial={{
                    sourceNpcId: String(rel.sourceNpcId),
                    targetNpcId: String(rel.targetNpcId),
                    relationshipType: rel.relationshipType,
                    description: rel.description,
                  }}
                  relId={rel.id}
                  onSaved={upsert}
                  trigger={
                    <Button variant="ghost" size="icon" className="size-7" aria-label={t("rel.edit")}>
                      <Pencil className="size-3.5" />
                    </Button>
                  }
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-danger hover:text-danger"
                  onClick={() => remove(rel)}
                  aria-label={t("rel.delete")}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
