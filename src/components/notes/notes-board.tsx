"use client";

import { useState } from "react";
import { Pin, PinOff, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { DeleteIconButton } from "@/components/shared/delete-icon-button";
import { EmptyState } from "@/components/shared/empty-state";
import { api } from "@/lib/client";
import {
  BulkToolbar,
  SelectOverlay,
  useBulkDelete,
  useBulkSelection,
} from "@/components/shared/bulk-select";
import { NOTE_COLORS } from "@/lib/constants";
import { noteColorClasses } from "@/lib/ui";
import { renderMarkdown } from "@/lib/markdown";
import { cn } from "@/lib/utils";
import { StickyNote } from "lucide-react";
import type { Note } from "@/db/schema";

export function NotesBoard({
  campaignId,
  initialNotes,
}: {
  campaignId: number;
  initialNotes: Note[];
}) {
  const t = useT();
  const [notes, setNotes] = useState<Note[]>(initialNotes);

  const sorted = [...notes].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });

  function upsert(note: Note) {
    setNotes((prev) => {
      const exists = prev.some((n) => n.id === note.id);
      return exists ? prev.map((n) => (n.id === note.id ? note : n)) : [note, ...prev];
    });
  }

  async function togglePin(note: Note) {
    const isPinned = !note.isPinned;
    upsert({ ...note, isPinned });
    try {
      await api.patch(`/api/notes/${note.id}`, { isPinned });
    } catch {
      toast.error("Failed to update note");
      upsert(note);
    }
  }

  const selection = useBulkSelection(sorted.map((n) => n.id));
  const deleteMany = useBulkDelete<Note>({
    entity: "notes",
    campaignId,
    onDeleted: (ids) => setNotes((prev) => prev.filter((x) => !ids.includes(x.id))),
    onRestored: (rows) => setNotes((prev) => [...rows, ...prev]),
  });

  async function remove(id: number) {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    try {
      await api.delete(`/api/notes/${id}`);
      toast.success("Note deleted");
    } catch {
      toast.error("Failed to delete note");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <BulkToolbar selection={selection} total={sorted.length} onDelete={deleteMany} />
        <NoteDialog campaignId={campaignId} onSaved={upsert} />
      </div>

      {sorted.length === 0 ? (
        <EmptyState
          icon={StickyNote}
          title="No notes yet"
          description="Jot down anything: lore, reminders, secrets. Pin the important ones to your dashboard."
        />
      ) : (
        <div className="columns-1 gap-4 sm:columns-2 lg:columns-3 [&>*]:mb-4">
          {sorted.map((note) => (
            <div
              key={note.id}
              data-record={`note-${note.id}`}
              className={cn(
                "group relative break-inside-avoid rounded-xl border p-4",
                noteColorClasses(note.color),
              )}
            >
              <SelectOverlay selection={selection} id={note.id} label={note.title || "Untitled note"} />
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-heading font-semibold">
                  {note.title || "Untitled note"}
                </h3>
                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    onClick={() => togglePin(note)}
                    aria-label={note.isPinned ? "Unpin" : "Pin"}
                  >
                    {note.isPinned ? (
                      <Pin className="size-4 text-primary" />
                    ) : (
                      <PinOff className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100" />
                    )}
                  </Button>
                  <NoteDialog
                    campaignId={campaignId}
                    note={note}
                    onSaved={upsert}
                    trigger={
                      <Button size="icon" variant="ghost" className="size-7 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100" aria-label="Edit">
                        <Pencil className="size-4" />
                      </Button>
                    }
                  />
                  <DeleteIconButton
                    label="note"
                    onConfirm={() => remove(note.id)}
                    buttonClassName="size-7 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                  />
                </div>
              </div>
              {note.content ? (
                <div
                  className="prose prose-invert prose-sm mt-2 text-sm text-muted-foreground"
                  dangerouslySetInnerHTML={{ __html: renderMarkdown(note.content, { secretLabel: t("secret.label") }) }}
                />
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function NoteDialog({
  campaignId,
  note,
  onSaved,
  trigger,
}: {
  campaignId: number;
  note?: Note;
  onSaved: (note: Note) => void;
  trigger?: React.ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [preview, setPreview] = useState(false);
  const [form, setForm] = useState({
    title: note?.title ?? "",
    content: note?.content ?? "",
    color: note?.color ?? "default",
  });

  function reset() {
    setForm({
      title: note?.title ?? "",
      content: note?.content ?? "",
      color: note?.color ?? "default",
    });
  }

  // An existing note saves as you type and when the dialog closes.
  const autosave = useAutosave({
    data: form,
    enabled: open && Boolean(note),
    save: async (d) => onSaved(await api.patch<Note>(`/api/notes/${note!.id}`, d)),
  });

  async function changeOpen(next: boolean) {
    if (next) {
      setOpen(true);
      reset();
      return;
    }
    if (note && !(await autosave.flush())) {
      toast.error(t("autosave.failed"));
      return;
    }
    setOpen(false);
  }

  async function save() {
    setPending(true);
    try {
      const saved = note
        ? await api.patch<Note>(`/api/notes/${note.id}`, form)
        : await api.post<Note>("/api/notes", { ...form, campaignId });
      toast.success(note ? "Note saved" : "Note created");
      onSaved(saved);
      setOpen(false);
      if (!note) setForm({ title: "", content: "", color: "default" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => void changeOpen(o)}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button data-create-trigger>
            <Plus className="size-4" /> New Note
          </Button>
        )}
      </DialogTrigger>
      <DialogContent guardUnsaved={!note}>
        <DialogHeader>
          <DialogTitle>{note ? "Edit note" : "New note"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <Field label="Title">
            <Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Note title" />
          </Field>
          <Field label="Content">
            <div className="flex justify-end mb-1">
              <button
                type="button"
                onClick={() => setPreview((v) => !v)}
                className="text-xs text-muted-foreground hover:text-foreground underline"
              >
                {preview ? "Edit" : "Preview"}
              </button>
            </div>
            {preview ? (
              <div
                className="prose prose-invert prose-sm min-h-[120px] rounded-md border border-border bg-muted/30 p-3 text-sm"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(form.content, { secretLabel: t("secret.label") }) }}
              />
            ) : (
              <Textarea
                value={form.content}
                onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
                onBlur={() => void autosave.flush()}
                rows={6}
              />
            )}
          </Field>
          <Field label="Color">
            <div className="flex flex-wrap gap-2">
              {NOTE_COLORS.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, color: c.key }))}
                  className={cn(
                    "size-7 rounded-full border-2 transition-transform",
                    form.color === c.key ? "scale-110 border-foreground" : "border-transparent",
                  )}
                  style={{ backgroundColor: c.swatch }}
                  aria-label={c.label}
                />
              ))}
            </div>
          </Field>
        </div>
        {note ? (
          <DialogFooter className="items-center sm:justify-between">
            <SaveStatus state={autosave} />
            <Button onClick={() => void changeOpen(false)} disabled={autosave.saving}>{t("autosave.done")}</Button>
          </DialogFooter>
        ) : (
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>Cancel</Button>
            <Button onClick={save} disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
