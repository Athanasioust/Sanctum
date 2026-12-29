"use client";

import { useState } from "react";
import { Plus, Eye, EyeOff, Pencil, Trash2, Image, Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field } from "@/components/shared/form";
import { MarkdownHelp } from "@/components/shared/markdown-help";
import { useT } from "@/components/i18n/i18n-provider";
import { EmptyState } from "@/components/shared/empty-state";
import { api } from "@/lib/client";
import { renderMarkdown } from "@/lib/markdown";
import { desktopBridge } from "@/lib/desktop";
import { hasSecrets } from "@/lib/secrets";
import type { Handout } from "@/db/schema";

type FormState = {
  title: string;
  content: string;
  imageUrl: string;
  isRevealed: boolean;
};

const BLANK: FormState = { title: "", content: "", imageUrl: "", isRevealed: false };

function HandoutDialog({
  campaignId,
  initial,
  handoutId,
  onSaved,
  trigger,
}: {
  campaignId: number;
  initial?: FormState;
  handoutId?: number;
  onSaved: (h: Handout) => void;
  trigger: React.ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(initial ?? BLANK);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function save() {
    if (!form.title.trim()) { toast.error(t("common.titleRequired")); return; }
    setSaving(true);
    try {
      const payload = {
        campaignId,
        title: form.title.trim(),
        content: form.content,
        imageUrl: form.imageUrl || null,
        isRevealed: form.isRevealed,
      };
      const saved: Handout = handoutId
        ? await api.patch(`/api/handouts/${handoutId}`, payload)
        : await api.post("/api/handouts", payload);
      onSaved(saved);
      toast.success(handoutId ? t("handout.updated") : t("handout.created"));
      setOpen(false);
      if (!handoutId) setForm(BLANK);
    } catch {
      toast.error(t("handout.saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{handoutId ? t("handout.edit") : t("handout.new")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
          <Field label={t("atlas.markerTitle")} required>
            <Input value={form.title} onChange={(e) => set("title", e.target.value)} placeholder={t("handout.titlePlaceholder")} />
          </Field>
          <Field label={t("handout.imageUrl")}>
            <Input value={form.imageUrl} onChange={(e) => set("imageUrl", e.target.value)} placeholder="https://…" />
          </Field>
          <Field label={t("handout.content")}>
            <div className="flex justify-end mb-1">
              <button
                type="button"
                onClick={() => setPreview((v) => !v)}
                className="text-xs text-muted-foreground hover:text-foreground underline"
              >
                {preview ? t("action.edit") : t("handout.preview")}
              </button>
            </div>
            {preview ? (
              <div
                className="prose prose-invert prose-sm min-h-[150px] rounded-md border border-border bg-muted/30 p-3 text-sm"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(form.content, { secretLabel: t("secret.label") }) }}
              />
            ) : (
              <Textarea
                value={form.content}
                onChange={(e) => set("content", e.target.value)}
                rows={8}
                placeholder={t("handout.contentPlaceholder")}
                className="font-mono text-sm"
              />
            )}
            <MarkdownHelp />
            <p className="mt-1 text-xs text-muted-foreground">{t("secret.hint")}</p>
          </Field>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={form.isRevealed} onChange={(e) => set("isRevealed", e.target.checked)} className="rounded" />
            {t("atlas.revealedToPlayers")}
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>{t("action.cancel")}</Button>
          <Button onClick={save} disabled={saving}>{saving ? t("common.saving") : t("action.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Export a handout as a PDF or PNG file. The desktop app renders and saves it
 * (with a save dialog); in a browser the print view opens in a new tab, where
 * the browser's own print dialog can save a PDF.
 *
 * Exports are for sharing, so `:::secret` passages are left out. A handout
 * that has some also offers a clearly labelled DM copy that keeps them.
 */
function ExportMenu({ handout }: { handout: Handout }) {
  const t = useT();
  const [busy, setBusy] = useState(false);

  const withSecrets = hasSecrets(handout.content);

  async function run(format: "pdf" | "png", dmCopy = false) {
    const desktop = desktopBridge();
    if (!desktop) {
      window.open(`/print/handout/${handout.id}${dmCopy ? "?copy=dm" : ""}`, "_blank", "noopener");
      return;
    }
    setBusy(true);
    try {
      const result = await desktop.exportHandout(handout.id, format, { dmCopy });
      if ("path" in result) {
        toast.success(t("handout.export.saved"), {
          description: result.path,
          action: {
            label: t("handout.export.showInFolder"),
            onClick: () => void desktop.showExportedFile(result.path),
          },
        });
      }
    } catch {
      toast.error(t("handout.export.failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          disabled={busy}
          title={t("handout.export.title")}
          aria-label={t("handout.export.title")}
        >
          <Download className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => void run("pdf")}>{t("handout.export.pdf")}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void run("png")}>{t("handout.export.png")}</DropdownMenuItem>
        {withSecrets ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
              {t("handout.export.dmCopyLabel")}
            </DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => void run("pdf", true)}>{t("handout.export.dmCopyPdf")}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void run("png", true)}>{t("handout.export.dmCopyPng")}</DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function HandoutCard({
  handout,
  campaignId,
  onUpdated,
  onDeleted,
}: {
  handout: Handout;
  campaignId: number;
  onUpdated: (h: Handout) => void;
  onDeleted: (id: number) => void;
}) {
  const t = useT();
  const [expanded, setExpanded] = useState(false);

  async function toggleReveal() {
    try {
      const saved: Handout = await api.patch(`/api/handouts/${handout.id}`, {
        isRevealed: !handout.isRevealed,
      });
      onUpdated(saved);
      toast.success(saved.isRevealed ? t("atlas.revealedToPlayers") : t("atlas.hiddenFromPlayers"));
    } catch {
      toast.error(t("handout.updateFailed"));
    }
  }

  async function remove() {
    if (!confirm(t("common.deleteQuoted", { name: handout.title }))) return;
    try {
      await api.delete(`/api/handouts/${handout.id}`);
      onDeleted(handout.id);
      toast.success(t("handout.deleted"));
    } catch {
      toast.error(t("handout.deleteFailed"));
    }
  }

  return (
    <div data-record={`handout-${handout.id}`} className={`rounded-xl border bg-card transition-colors ${handout.isRevealed ? "border-primary/30" : "border-border"}`}>
      <div className="flex items-start gap-3 p-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold">{handout.title}</h3>
            {handout.isRevealed ? (
              <Badge className="bg-primary/15 text-primary border-primary/20">{t("handout.revealed")}</Badge>
            ) : (
              <Badge variant="secondary">{t("handout.hidden")}</Badge>
            )}
          </div>
          {handout.imageUrl && (
            <p className="mt-1 text-xs text-muted-foreground truncate">{t("handout.imageAttached")}</p>
          )}
          {handout.content && !expanded && (
            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{handout.content.slice(0, 200)}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={toggleReveal}
            title={handout.isRevealed ? t("atlas.hiddenFromPlayersToggle") : t("atlas.revealToPlayers")}
            aria-label={handout.isRevealed ? t("atlas.hiddenFromPlayersToggle") : t("atlas.revealToPlayers")}
          >
            {handout.isRevealed ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </Button>
          <ExportMenu handout={handout} />
          <HandoutDialog
            campaignId={campaignId}
            initial={{ title: handout.title, content: handout.content, imageUrl: handout.imageUrl ?? "", isRevealed: handout.isRevealed }}
            handoutId={handout.id}
            onSaved={onUpdated}
            trigger={
              <Button variant="ghost" size="icon" className="size-8" aria-label={t("common.editNamed", { name: handout.title })}>
                <Pencil className="size-3.5" />
              </Button>
            }
          />
          <Button variant="ghost" size="icon" className="size-8 text-danger hover:text-danger" onClick={remove} aria-label={t("common.deleteNamed", { name: handout.title })}>
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-border p-4">
          {handout.imageUrl && (
            <img
              src={handout.imageUrl}
              alt={handout.title}
              className="mb-4 max-h-80 w-full rounded-lg object-contain"
              onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
            />
          )}
          {handout.content && (
            <div
              className="prose prose-invert prose-sm text-sm"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(handout.content, { secretLabel: t("secret.label") }) }}
            />
          )}
        </div>
      )}

      {(handout.content || handout.imageUrl) && (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="w-full rounded-b-xl border-t border-border py-2 text-center text-xs text-muted-foreground hover:bg-muted/40 hover:text-foreground transition-colors"
        >
          {expanded ? t("handout.collapse") : t("handout.expand")}
        </button>
      )}
    </div>
  );
}

export function HandoutsManager({
  campaignId,
  initialHandouts,
}: {
  campaignId: number;
  initialHandouts: Handout[];
}) {
  const t = useT();
  const [handouts, setHandouts] = useState<Handout[]>(initialHandouts);
  const [showRevealedOnly, setShowRevealedOnly] = useState(false);

  function upsert(h: Handout) {
    setHandouts((prev) => {
      const exists = prev.some((x) => x.id === h.id);
      return exists ? prev.map((x) => (x.id === h.id ? h : x)) : [h, ...prev];
    });
  }

  const visible = handouts.filter((h) => !showRevealedOnly || h.isRevealed);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={showRevealedOnly}
            onChange={(e) => setShowRevealedOnly(e.target.checked)}
            className="rounded"
          />
          {t("handout.onlyRevealed")}
        </label>
        <HandoutDialog
          campaignId={campaignId}
          onSaved={upsert}
          trigger={
            <Button data-create-trigger size="sm">
              <Plus className="size-4" /> {t("handout.new")}
            </Button>
          }
        />
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={Image}
          title={t("handout.none")}
          description={t("handout.noneHint")}
        />
      ) : (
        <div className="space-y-3">
          {visible.map((h) => (
            <HandoutCard
              key={h.id}
              handout={h}
              campaignId={campaignId}
              onUpdated={upsert}
              onDeleted={(id) => setHandouts((prev) => prev.filter((x) => x.id !== id))}
            />
          ))}
        </div>
      )}
    </div>
  );
}
