"use client";

import { useState } from "react";
import { format } from "date-fns";
import { Plus, ScrollText, MapPin, Users, CheckCircle2, Circle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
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
import { SaveStatus, useAutosave } from "@/components/shared/autosave";
import { useT } from "@/components/i18n/i18n-provider";
import { CheckboxGroup } from "@/components/shared/checkbox-group";
import { EmptyState } from "@/components/shared/empty-state";
import { EntityActions } from "@/components/shared/entity-actions";
import { api } from "@/lib/client";
import { STORY_EVENT_TYPES } from "@/lib/constants";
import { statusClasses } from "@/lib/ui";
import { cn } from "@/lib/utils";
import type { StoryEvent } from "@/db/schema";
import { term } from "@/lib/i18n/terms";

type Option = { id: number; name: string };

const FILTERS = [
  "all",
  ...STORY_EVENT_TYPES.map((type) => type.key),
];

export function StoryTimeline({
  campaignId,
  initialEvents,
  npcs,
  locations,
}: {
  campaignId: number;
  initialEvents: StoryEvent[];
  npcs: Option[];
  locations: Option[];
}) {
  const t = useT();
  const [events, setEvents] = useState<StoryEvent[]>(initialEvents);
  const [filter, setFilter] = useState("all");

  const npcName = (id: number) => npcs.find((n) => n.id === id)?.name ?? t("faction.npcFallback", { id });
  const locName = (id: number) => locations.find((l) => l.id === id)?.name ?? t("story.locationFallback", { id });

  function upsert(e: StoryEvent) {
    setEvents((prev) =>
      prev.some((x) => x.id === e.id) ? prev.map((x) => (x.id === e.id ? e : x)) : [e, ...prev],
    );
  }

  async function toggleStatus(e: StoryEvent) {
    const status = e.status === "open" ? "resolved" : "open";
    upsert({ ...e, status });
    try {
      await api.patch(`/api/story-events/${e.id}`, { status });
    } catch {
      toast.error(t("common.failedUpdate"));
      upsert(e);
    }
  }

  const filtered = (filter === "all" ? events : events.filter((e) => e.eventType === filter)).sort(
    (a, b) => {
      const an = a.sessionNumber ?? -1;
      const bn = b.sessionNumber ?? -1;
      if (an !== bn) return bn - an;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    },
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-lg border border-border bg-card p-1">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                filter === f ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f === "all" ? t("common.all") : term(t, "storyEvent", f)}
            </button>
          ))}
        </div>
        <EventDialog campaignId={campaignId} npcs={npcs} locations={locations} onSaved={upsert} />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title={t("story.none")}
          description={t("story.noneHint")}
        />
      ) : (
        <div className="relative space-y-3 border-l border-border pl-6">
          {filtered.map((e) => {
            return (
              <div key={e.id} data-record={`story_event-${e.id}`} className="relative rounded-xl border border-border bg-card p-4">
                <span className="absolute -left-[27px] top-5 size-3 rounded-full border-2 border-background bg-primary" />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-medium">{e.title}</h3>
                      <Badge variant="secondary">{term(t, "storyEvent", e.eventType)}</Badge>
                      {e.sessionNumber != null ? (
                        <Badge variant="outline">{t("common.sessionN", { number: e.sessionNumber })}</Badge>
                      ) : null}
                      {e.eventType === "plot_thread" ? (
                        <button onClick={() => toggleStatus(e)}>
                          <Badge className={cn("capitalize gap-1", statusClasses(e.status))}>
                            {e.status === "resolved" ? <CheckCircle2 className="size-3" /> : <Circle className="size-3" />}
                            {term(t, "status", e.status)}
                          </Badge>
                        </button>
                      ) : null}
                    </div>
                    {(e.inWorldDate || e.realDate) ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {[e.inWorldDate, e.realDate].filter(Boolean).join(" · ")}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1">
                    <EventDialog
                      campaignId={campaignId}
                      npcs={npcs}
                      locations={locations}
                      event={e}
                      onSaved={upsert}
                      trigger={<Button size="sm" variant="outline">{t("action.edit")}</Button>}
                    />
                    <EntityActions deleteEndpoint={`/api/story-events/${e.id}`} kind="event" />
                  </div>
                </div>
                {e.description ? (
                  <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{e.description}</p>
                ) : null}
                {(e.linkedNpcIds.length > 0 || e.linkedLocationIds.length > 0) && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {e.linkedNpcIds.map((id) => (
                      <Badge key={`n${id}`} variant="secondary" className="gap-1">
                        <Users className="size-3" /> {npcName(id)}
                      </Badge>
                    ))}
                    {e.linkedLocationIds.map((id) => (
                      <Badge key={`l${id}`} variant="secondary" className="gap-1">
                        <MapPin className="size-3" /> {locName(id)}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function EventDialog({
  campaignId,
  npcs,
  locations,
  event,
  onSaved,
  trigger,
}: {
  campaignId: number;
  npcs: Option[];
  locations: Option[];
  event?: StoryEvent;
  onSaved: (e: StoryEvent) => void;
  trigger?: React.ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [form, setForm] = useState({
    title: event?.title ?? "",
    description: event?.description ?? "",
    eventType: event?.eventType ?? "event",
    status: event?.status ?? "open",
    sessionNumber: event?.sessionNumber != null ? String(event.sessionNumber) : "",
    inWorldDate: event?.inWorldDate ?? "",
    linkedNpcIds: (event?.linkedNpcIds ?? []).map(String),
    linkedLocationIds: (event?.linkedLocationIds ?? []).map(String),
  });

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  const payload = {
    campaignId,
    title: form.title,
    description: form.description,
    eventType: form.eventType,
    status: form.status,
    sessionNumber: form.sessionNumber ? Number(form.sessionNumber) : null,
    inWorldDate: form.inWorldDate || null,
    linkedNpcIds: form.linkedNpcIds.map(Number),
    linkedLocationIds: form.linkedLocationIds.map(Number),
  };

  // Editing an existing event saves as you go and when the dialog closes.
  const autosave = useAutosave({
    data: payload,
    enabled: open && Boolean(event),
    canSave: (d) => d.title.trim().length > 0,
    save: async (d) => onSaved(await api.patch<StoryEvent>(`/api/story-events/${event!.id}`, d)),
  });

  async function changeOpen(next: boolean) {
    if (next || !event) {
      setOpen(next);
      return;
    }
    if (!form.title.trim()) {
      toast.error(t("common.titleRequired"));
      return;
    }
    if (!(await autosave.flush())) {
      toast.error(t("autosave.failed"));
      return;
    }
    setOpen(false);
  }

  async function save() {
    if (!form.title.trim()) {
      toast.error(t("common.titleRequired"));
      return;
    }
    setPending(true);
    try {
      const saved = event
        ? // On edit the original real-world timestamp is preserved (omitted here).
          await api.patch<StoryEvent>(`/api/story-events/${event.id}`, payload)
        : // New events are stamped with the real date from the system clock.
          await api.post<StoryEvent>("/api/story-events", {
            ...payload,
            realDate: format(new Date(), "yyyy-MM-dd"),
          });
      toast.success(event ? t("calendar.eventSaved") : t("story.created"));
      onSaved(saved);
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("npc.saveFailed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => void changeOpen(o)}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button data-create-trigger>
            <Plus className="size-4" /> {t("story.newButton")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto" guardUnsaved={!event}>
        <DialogHeader>
          <DialogTitle>{event ? t("calendar.editEvent") : t("palette.action.newStoryEvent")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <Field label={t("atlas.markerTitle")} required>
            <Input value={form.title} onChange={(e) => set("title", e.target.value)} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label={t("common.type")}>
              <Select value={form.eventType} onValueChange={(v) => set("eventType", v as typeof form.eventType)}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STORY_EVENT_TYPES.map(({ key }) => <SelectItem key={key} value={key}>{term(t, "storyEvent", key)}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            {form.eventType === "plot_thread" ? (
              <Field label={t("common.status")}>
                <Select value={form.status} onValueChange={(v) => set("status", v as typeof form.status)}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">{t("story.open")}</SelectItem>
                    <SelectItem value="resolved">{t("story.resolved")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            ) : null}
            <Field label={t("story.sessionNumber")}>
              <Input type="number" value={form.sessionNumber} onChange={(e) => set("sessionNumber", e.target.value)} />
            </Field>
          </div>
          <Field label={t("story.inWorldDate")} hint={t("story.inWorldDateHint")}>
            <Input value={form.inWorldDate} onChange={(e) => set("inWorldDate", e.target.value)} placeholder={t("story.inWorldDatePlaceholder")} />
          </Field>
          <Field label={t("common.description")}>
            <Textarea value={form.description} onChange={(e) => set("description", e.target.value)} onBlur={() => void autosave.flush()} rows={4} />
          </Field>
          {npcs.length > 0 ? (
            <Field label={t("story.linkedNpcs")}>
              <CheckboxGroup columns={2} options={npcs.map((n) => ({ value: String(n.id), label: n.name }))} value={form.linkedNpcIds} onChange={(v) => set("linkedNpcIds", v)} />
            </Field>
          ) : null}
          {locations.length > 0 ? (
            <Field label={t("story.linkedLocations")}>
              <CheckboxGroup columns={2} options={locations.map((l) => ({ value: String(l.id), label: l.name }))} value={form.linkedLocationIds} onChange={(v) => set("linkedLocationIds", v)} />
            </Field>
          ) : null}
        </div>
        {event ? (
          <DialogFooter className="items-center sm:justify-between">
            <SaveStatus state={autosave} />
            <Button onClick={() => void changeOpen(false)} disabled={autosave.saving}>{t("autosave.done")}</Button>
          </DialogFooter>
        ) : (
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>{t("action.cancel")}</Button>
            <Button onClick={save} disabled={pending}>{pending ? t("common.saving") : t("action.save")}</Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
