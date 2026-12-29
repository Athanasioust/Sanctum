"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp, AlertTriangle, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Field } from "@/components/shared/form";
import { EmptyState } from "@/components/shared/empty-state";
import { api } from "@/lib/client";
import { ABILITIES } from "@/lib/constants";
import { abilityModifier, formatModifier } from "@/lib/dnd";
import type { ParsedCharacterSheet } from "@/lib/pdf-character-sheet";
import type { Character } from "@/db/schema";
import { useT } from "@/components/i18n/i18n-provider";
import { Rich } from "@/components/i18n/rich";
import { term } from "@/lib/i18n/terms";

type ParseResponse = ParsedCharacterSheet & { fileName: string };

export function CharacterSheetImport({ campaignId }: { campaignId: number }) {
  const t = useT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);

  const [parsing, setParsing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [sheet, setSheet] = useState<ParseResponse | null>(null);
  const [name, setName] = useState("");
  const [withSpells, setWithSpells] = useState(true);
  const [withInventory, setWithInventory] = useState(true);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setParsing(true);
    setSheet(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const parsed = await api.upload<ParseResponse>("/api/import/character-sheet", fd);
      setSheet(parsed);
      setName(parsed.character.name);
      toast.success(t.n("sheet.read", parsed.fieldCount));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("sheet.readFailed"), {
        duration: 10000,
      });
    } finally {
      setParsing(false);
    }
  }

  async function createCharacter() {
    if (!sheet) return;
    if (!name.trim()) {
      toast.error(t("sheet.needName"));
      return;
    }
    setCreating(true);
    try {
      const { character } = await api.post<{ character: Character }>(
        "/api/import/character-sheet/commit",
        {
          campaignId,
          character: { ...sheet.character, name: name.trim() },
          spells: withSpells ? sheet.spells : [],
          spellSlots: withSpells ? sheet.spellSlots : [],
          inventory: withInventory ? sheet.inventory : [],
        },
      );
      toast.success(t("sheet.added", { name: character.name }));
      router.push(`/campaign/${campaignId}/characters`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("sheet.createFailed"));
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-heading text-lg font-semibold">{t("sheet.title")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("sheet.hint")}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          <Rich
            text={t("sheet.fillableHint")}
            parts={{
              fillable: <strong className="font-medium text-foreground">{t("sheet.fillable")}</strong>,
              flattened: <em>{t("sheet.flattened")}</em>,
            }}
          />
        </p>

        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Button
          variant="outline"
          className="mt-4"
          disabled={parsing}
          onClick={() => input.current?.click()}
        >
          <FileUp className="size-4" /> {parsing ? t("sheet.reading") : t("sheet.choose")}
        </Button>
      </div>

      {!sheet ? (
        <EmptyState
          icon={FileUp}
          title={t("sheet.none")}
          description={t("sheet.noneHint")}
        />
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-heading text-lg font-semibold">{t("sheet.whatRead")}</h3>
              <Badge variant="outline">
                {t("sheet.fileFields", { file: sheet.fileName, count: sheet.fieldCount })}
              </Badge>
            </div>

            <Field label={t("common.name")} className="mt-4 max-w-sm" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>

            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <Stat label={t("char.class")}>
                {[sheet.character.class, sheet.character.level].filter(Boolean).join(" ") || "-"}
              </Stat>
              <Stat label={t("char.race")}>{sheet.character.race || "-"}</Stat>
              <Stat label={t("char.background")}>{sheet.character.background || "-"}</Stat>
              <Stat label={t("char.alignment")}>{sheet.character.alignment ? term(t, "alignment", sheet.character.alignment) : "-"}</Stat>
              <Stat label={t("char.armorClass")}>{sheet.character.armorClass}</Stat>
              <Stat label={t("sheet.hitPoints")}>
                {sheet.character.hpCurrent} / {sheet.character.hpMax}
              </Stat>
              <Stat label={t("char.speed")}>{t("sheet.feet", { feet: sheet.character.speed })}</Stat>
              <Stat label={t("char.proficiency")}>{formatModifier(sheet.character.proficiencyBonus)}</Stat>
            </dl>

            <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {ABILITIES.map((ability) => {
                const score = sheet.character[ability.key];
                return (
                  <div
                    key={ability.key}
                    className="rounded-lg border border-border bg-background p-2 text-center"
                  >
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                      {ability.short}
                    </div>
                    <div className="font-heading text-lg font-semibold">{score}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatModifier(abilityModifier(score))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap gap-2 text-xs text-muted-foreground">
              <Badge variant="outline">
                {t("sheet.saveProfs", { count: sheet.character.savingThrowProficiencies.length })}
              </Badge>
              <Badge variant="outline">
                {t("sheet.skillProfs", { count: sheet.character.skillProficiencies.length })}
              </Badge>
              <Badge variant="outline">
                {t("sheet.features", { count: sheet.character.featuresAndTraits.length })}
              </Badge>
              <Badge variant="outline">{t("sheet.languages", { count: sheet.character.languages.length })}</Badge>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-border bg-card p-5">
            <h3 className="font-heading text-lg font-semibold">{t("sheet.alsoImport")}</h3>
            <label className="flex items-center justify-between gap-4 text-sm">
              <span>
                {t("char.tab.spells")}
                <span className="text-muted-foreground">
                  {" "}{t("sheet.spellsFound", { count: sheet.spells.length, levels: sheet.spellSlots.length })}
                </span>
              </span>
              <Switch
                checked={withSpells}
                onCheckedChange={setWithSpells}
                disabled={sheet.spells.length === 0 && sheet.spellSlots.length === 0}
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-sm">
              <span>
                {t("sheet.equipment")}
                <span className="text-muted-foreground"> {t("sheet.itemsFound", { count: sheet.inventory.length })}</span>
              </span>
              <Switch
                checked={withInventory}
                onCheckedChange={setWithInventory}
                disabled={sheet.inventory.length === 0}
              />
            </label>
          </div>

          {sheet.warnings.length > 0 ? (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
              <p className="flex items-center gap-2 text-sm font-medium text-amber-500">
                <AlertTriangle className="size-4" /> {t("sheet.check")}
              </p>
              <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                {sheet.warnings.map((warning) => (
                  <li key={warning.key}>
                    {warning.count === undefined ? t(warning.key) : t.n(warning.key, warning.count)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <Button onClick={createCharacter} disabled={creating}>
            <UserPlus className="size-4" /> {creating ? t("common.creating") : t("char.create")}
          </Button>
        </div>
      )}
    </div>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}
