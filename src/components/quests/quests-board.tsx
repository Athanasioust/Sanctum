"use client";

import { useState } from "react";
import { Plus, CheckCircle2, Clock, XCircle, PauseCircle, ChevronDown, ChevronUp, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { SaveStatus, useAutosave } from "@/components/shared/autosave";
import { useT } from "@/components/i18n/i18n-provider";
import { EmptyState } from "@/components/shared/empty-state";
import { api } from "@/lib/client";
import {
  BulkToolbar,
  SelectOverlay,
  useBulkDelete,
  useBulkSelection,
  type BulkSelection,
} from "@/components/shared/bulk-select";
import { ListTodo } from "lucide-react";
import type { Quest } from "@/db/schema";
import type { SubObjective } from "@/db/schema";

const STATUS_CONFIG = {
  active: { labelKey: "quest.status.active", icon: Clock, class: "bg-blue-500/15 text-blue-400 border-blue-500/20" },
  "on-hold": { labelKey: "quest.status.onHold", icon: PauseCircle, class: "bg-amber-500/15 text-amber-400 border-amber-500/20" },
  completed: { labelKey: "quest.status.completed", icon: CheckCircle2, class: "bg-green-500/15 text-green-400 border-green-500/20" },
  failed: { labelKey: "quest.status.failed", icon: XCircle, class: "bg-red-500/15 text-red-400 border-red-500/20" },
} as const;

type QuestStatus = keyof typeof STATUS_CONFIG;

function StatusBadge({ status }: { status: QuestStatus }) {
  const t = useT();
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.active;
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.class}`}>
      <Icon className="size-3" />
      {t(cfg.labelKey)}
    </span>
  );
}

type QuestFormState = {
  title: string;
  description: string;
  status: QuestStatus;
  reward: string;
  notes: string;
};

const BLANK: QuestFormState = {
  title: "",
  description: "",
  status: "active",
  reward: "",
  notes: "",
};

function QuestDialog({
  campaignId,
  initial,
  questId,
  onSaved,
  trigger,
}: {
  campaignId: number;
  initial?: QuestFormState;
  questId?: number;
  onSaved: (q: Quest) => void;
  trigger: React.ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<QuestFormState>(initial ?? BLANK);
  const [saving, setSaving] = useState(false);

  // Only the fields this form edits: sub-objectives and links are managed on
  // the card and must survive an edit here.
  const edits = {
    title: form.title.trim(),
    description: form.description,
    status: form.status,
    reward: form.reward,
    notes: form.notes,
  };
  const autosave = useAutosave({
    data: edits,
    enabled: open && questId !== undefined,
    canSave: (d) => d.title.length > 0,
    save: async (d) => onSaved(await api.patch<Quest>(`/api/quests/${questId}`, d)),
  });

  async function changeOpen(next: boolean) {
    if (next || questId === undefined) {
      // Reopening an existing quest starts from its current values.
      if (next && initial) setForm(initial);
      setOpen(next);
      return;
    }
    if (!form.title.trim()) { toast.error(t("common.titleRequired")); return; }
    if (!(await autosave.flush())) {
      toast.error(t("autosave.failed"));
      return;
    }
    setOpen(false);
  }

  function set(key: keyof QuestFormState, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function save() {
    if (!form.title.trim()) { toast.error(t("common.titleRequired")); return; }
    setSaving(true);
    try {
      const saved: Quest = questId
        ? await api.patch(`/api/quests/${questId}`, edits)
        : await api.post("/api/quests", {
            campaignId,
            ...edits,
            subObjectives: [],
            linkedNpcIds: [],
            linkedLocationIds: [],
          });
      onSaved(saved);
      toast.success(questId ? t("quest.updated") : t("quest.created"));
      setOpen(false);
      if (!questId) setForm(BLANK);
    } catch {
      toast.error(t("quest.saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => void changeOpen(o)}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-lg" guardUnsaved={questId === undefined}>
        <DialogHeader>
          <DialogTitle>{questId ? t("quest.edit") : t("quest.new")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <Field label={t("atlas.markerTitle")} required>
            <Input value={form.title} onChange={(e) => set("title", e.target.value)} placeholder={t("quest.titlePlaceholder")} />
          </Field>
          <Field label={t("common.description")}>
            <Textarea value={form.description} onChange={(e) => set("description", e.target.value)} onBlur={() => void autosave.flush()} rows={3} placeholder={t("quest.detailsPlaceholder")} />
          </Field>
          <Field label={t("common.status")}>
            <Select value={form.status} onValueChange={(v) => set("status", v as QuestStatus)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(STATUS_CONFIG).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{t(v.labelKey)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("gen.field.reward")}>
            <Input value={form.reward} onChange={(e) => set("reward", e.target.value)} placeholder={t("quest.rewardPlaceholder")} />
          </Field>
          <Field label={t("common.dmNotes")}>
            <Textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} onBlur={() => void autosave.flush()} rows={2} placeholder={t("common.privateNotes")} />
          </Field>
        </div>
        {questId !== undefined ? (
          <DialogFooter className="items-center sm:justify-between">
            <SaveStatus state={autosave} />
            <Button onClick={() => void changeOpen(false)} disabled={autosave.saving}>{t("autosave.done")}</Button>
          </DialogFooter>
        ) : (
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{t("action.cancel")}</Button>
            <Button onClick={save} disabled={saving}>{saving ? t("common.saving") : t("action.save")}</Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

function QuestCard({
  quest,
  campaignId,
  onUpdated,
  onDeleted,
  selection,
}: {
  quest: Quest;
  campaignId: number;
  onUpdated: (q: Quest) => void;
  onDeleted: (id: number) => void;
  selection: BulkSelection;
}) {
  const t = useT();
  const [expanded, setExpanded] = useState(false);
  const subObjectives = (quest.subObjectives ?? []) as SubObjective[];

  async function toggleSubObjective(index: number) {
    const updated = subObjectives.map((s, i) =>
      i === index ? { ...s, checked: !s.checked } : s,
    );
    try {
      const saved: Quest = await api.patch(`/api/quests/${quest.id}`, { subObjectives: updated });
      onUpdated(saved);
    } catch {
      toast.error(t("quest.objectiveFailed"));
    }
  }

  async function remove() {
    if (!confirm(t("quest.deleteConfirm", { name: quest.title }))) return;
    try {
      await api.delete(`/api/quests/${quest.id}`);
      onDeleted(quest.id);
      toast.success(t("quest.deleted"));
    } catch {
      toast.error(t("quest.deleteFailed"));
    }
  }

  return (
    <div data-record={`quest-${quest.id}`} className="relative rounded-xl border border-border bg-card">
      <SelectOverlay selection={selection} id={quest.id} label={quest.title} />
      <div className="flex items-start gap-3 p-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{quest.title}</h3>
            <StatusBadge status={quest.status as QuestStatus} />
          </div>
          {quest.description && (
            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{quest.description}</p>
          )}
          {quest.reward && (
            <p className="mt-1 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{t("quest.rewardLine")}</span> {quest.reward}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <QuestDialog
            campaignId={campaignId}
            initial={{ title: quest.title, description: quest.description, status: quest.status as QuestStatus, reward: quest.reward, notes: quest.notes }}
            questId={quest.id}
            onSaved={onUpdated}
            trigger={
              <Button variant="ghost" size="icon" className="size-8" aria-label={t("common.editNamed", { name: quest.title })}>
                <Pencil className="size-3.5" />
              </Button>
            }
          />
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-danger hover:text-danger"
            onClick={remove}
            aria-label={t("common.deleteNamed", { name: quest.title })}
          >
            <Trash2 className="size-3.5" />
          </Button>
          {subObjectives.length > 0 && (
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              aria-label={t("quest.objectives")}
            >
              {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </Button>
          )}
        </div>
      </div>
      {expanded && subObjectives.length > 0 && (
        <div className="border-t border-border px-4 pb-4 pt-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">{t("quest.objectives")}</p>
          <ul className="space-y-1.5">
            {subObjectives.map((s, i) => (
              <li key={i} className="flex items-start gap-2">
                <button
                  onClick={() => toggleSubObjective(i)}
                  className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border transition-colors ${
                    s.checked
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card"
                  }`}
                >
                  {s.checked && <CheckCircle2 className="size-3" />}
                </button>
                <span className={`text-sm ${s.checked ? "line-through text-muted-foreground" : ""}`}>
                  {s.text}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const STATUS_ORDER: QuestStatus[] = ["active", "on-hold", "completed", "failed"];

export function QuestsBoard({
  campaignId,
  initialQuests,
}: {
  campaignId: number;
  initialQuests: Quest[];
}) {
  const t = useT();
  const [quests, setQuests] = useState<Quest[]>(initialQuests);
  const [filter, setFilter] = useState<QuestStatus | "all">("all");

  function upsert(q: Quest) {
    setQuests((prev) => {
      const exists = prev.some((x) => x.id === q.id);
      return exists ? prev.map((x) => (x.id === q.id ? q : x)) : [q, ...prev];
    });
  }

  const visible = quests
    .filter((q) => filter === "all" || q.status === filter)
    .sort((a, b) => STATUS_ORDER.indexOf(a.status as QuestStatus) - STATUS_ORDER.indexOf(b.status as QuestStatus));
  const selection = useBulkSelection(visible.map((q) => q.id));
  const deleteMany = useBulkDelete<Quest>({
    entity: "quests",
    campaignId,
    onDeleted: (ids) => setQuests((prev) => prev.filter((x) => !ids.includes(x.id))),
    onRestored: (rows) => setQuests((prev) => [...rows, ...prev]),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(["all", ...STATUS_ORDER] as const).map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                filter === s
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:border-primary/50"
              }`}
            >
              {s === "all" ? t("common.all") : t(STATUS_CONFIG[s].labelKey)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BulkToolbar selection={selection} total={visible.length} onDelete={deleteMany} />
          <QuestDialog
            campaignId={campaignId}
            onSaved={upsert}
            trigger={
              <Button data-create-trigger size="sm">
                <Plus className="size-4" /> {t("quest.new")}
              </Button>
            }
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={ListTodo}
          title={t("quest.none")}
          description={t("quest.noneHint")}
        />
      ) : (
        <div className="space-y-3">
          {visible.map((q) => (
            <QuestCard
              key={q.id}
              quest={q}
              campaignId={campaignId}
              onUpdated={upsert}
              onDeleted={(id) => setQuests((prev) => prev.filter((x) => x.id !== id))}
              selection={selection}
            />
          ))}
        </div>
      )}
    </div>
  );
}
