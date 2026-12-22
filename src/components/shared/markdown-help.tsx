"use client";

import { useId, useState } from "react";
import { CircleHelp } from "lucide-react";
import { useT } from "@/components/i18n/i18n-provider";
import type { TranslationKey } from "@/lib/i18n";

/** Every piece of syntax `renderMarkdown` knows, written around its own name. */
const SYNTAX: { key: TranslationKey; sample: (word: string) => string }[] = [
  { key: "mdHelp.heading", sample: (w) => `# ${w}\n## ${w}` },
  { key: "mdHelp.bold", sample: (w) => `**${w}**` },
  { key: "mdHelp.italic", sample: (w) => `*${w}*` },
  { key: "mdHelp.list", sample: () => "- 1\n- 2" },
  { key: "mdHelp.numbered", sample: () => "1. A\n2. B" },
  { key: "mdHelp.checklist", sample: () => "- [ ] A\n- [x] B" },
  { key: "mdHelp.table", sample: () => "| A | B |\n| :-- | --: |\n| 1 | 2 |" },
  { key: "mdHelp.link", sample: (w) => `[${w}](https://example.com)` },
  { key: "mdHelp.quote", sample: (w) => `> ${w}` },
  { key: "mdHelp.code", sample: () => "`1d20 + 5`" },
  { key: "mdHelp.rule", sample: () => "---" },
  { key: "mdHelp.secret", sample: () => ":::secret\n…\n:::" },
];

/** A "Formatting help" toggle for a Markdown editor, listing the supported syntax. */
export function MarkdownHelp() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={id}
        className="inline-flex items-center gap-1 text-xs text-muted-foreground underline hover:text-foreground"
      >
        <CircleHelp className="size-3.5" /> {t("mdHelp.title")}
      </button>
      {open ? (
        <div
          id={id}
          data-testid="markdown-help"
          className="mt-2 max-h-56 overflow-y-auto rounded-md border border-border bg-muted/30 p-3 text-xs"
        >
          <dl className="grid grid-cols-[auto_1fr] items-start gap-x-4 gap-y-2">
            {SYNTAX.map(({ key, sample }) => (
              <div key={key} className="contents">
                <dt className="text-muted-foreground">{t(key)}</dt>
                <dd>
                  <code className="whitespace-pre-wrap font-mono">{sample(t(key).split(",")[0])}</code>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-muted-foreground">{t("mdHelp.tableHint")}</p>
        </div>
      ) : null}
    </div>
  );
}
