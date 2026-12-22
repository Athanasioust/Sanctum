import { splitSecrets } from "@/lib/secrets";

/**
 * Minimal safe markdown-to-HTML renderer.
 * Supports: headings, bold, italic, inline code, code blocks, blockquotes,
 * unordered/ordered lists, checklists, tables, links, horizontal rules,
 * paragraph breaks, and `:::secret` blocks (see src/lib/secrets.ts), drawn as
 * a "DM only" box.
 *
 * How it stays safe: all text is HTML-escaped before any rule runs, so content
 * can never inject markup, and a link is only made for an http, https or mailto
 * address. Images are deliberately not supported: a remote one would make every
 * player's device call an outside server.
 *
 * How rules stay out of each other's way: anything finished (code, a link, a
 * table, a checklist) is swapped for a placeholder that no later rule matches,
 * and put back at the very end.
 *
 * Secret blocks are rendered, not removed: anything meant for players must
 * have been through `stripSecrets` on the server before it gets here.
 */

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Exactly undoes `escapeHtml`. */
function unescapeHtml(str: string): string {
  return str
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
}

export type RenderMarkdownOptions = {
  /** Heading on a secret block, in the DM's language. */
  secretLabel?: string;
  /**
   * Make checklist boxes clickable. Each then carries `data-task`, the line it
   * is on, for `toggleTask`. Off everywhere but the notes board.
   */
  interactiveTasks?: boolean;
};

/** The start of a checklist line, up to and including its box. */
const TASK_START = /^([ \t]*[-*+] \[)([ xX])(\])(?=\s|$)/;

/** Tick or untick the checklist box on one line of the text. */
export function toggleTask(raw: string, line: number): string {
  const lines = raw.split("\n");
  if (lines[line] === undefined) return raw;
  lines[line] = lines[line].replace(
    TASK_START,
    (_, open: string, mark: string, close: string) => open + (mark === " " ? "x" : " ") + close,
  );
  return lines.join("\n");
}

export function renderMarkdown(raw: string, options: RenderMarkdownOptions = {}): string {
  // The control characters used as placeholders can't come from the text.
  let source = raw.replace(/[\x00\x01]/g, "");
  if (options.interactiveTasks) {
    // Note each box's line number beside it, before anything moves lines about.
    source = source
      .split("\n")
      .map((line, i) => line.replace(TASK_START, `$&\x01${i}\x01`))
      .join("\n");
  }
  // Line numbers left over are in code blocks, where a box is only text.
  return renderSegments(source, options).replace(/\x01\d+\x01/g, "");
}

function renderSegments(source: string, options: RenderMarkdownOptions): string {
  const segments = splitSecrets(source);
  if (!segments.some((s) => s.secret)) return renderPlain(source);
  const label = escapeHtml(options.secretLabel ?? "DM only");
  return segments
    .map((s) =>
      s.secret
        ? `<div class="md-secret" data-secret=""><div class="md-secret-label">${label}</div>${renderPlain(s.text)}</div>`
        : renderPlain(s.text),
    )
    .filter(Boolean)
    .join("\n");
}

/** Finished HTML, swapped out of the text for a placeholder until the end. */
class Finished {
  private html: string[] = [];

  /** Hide a piece. "B" stands as a block of its own; "I" sits inside a line. */
  hide(kind: "B" | "I", html: string): string {
    this.html.push(html);
    return `\x00${kind}${this.html.length - 1}\x00`;
  }

  /** Change the hidden pieces that this text mentions. */
  edit(text: string, change: (html: string) => string): void {
    for (const [, i] of text.matchAll(/\x00[BI](\d+)\x00/g)) {
      this.html[Number(i)] = change(this.html[Number(i)]);
    }
  }

  /** Put everything back. A piece can itself hold earlier ones (code in a link). */
  restore(text: string): string {
    return text.replace(/\x00[BI](\d+)\x00/g, (_, i) => this.restore(this.html[Number(i)] ?? ""));
  }
}

/** Bold and italic, on text that is already escaped. */
function emphasis(text: string): string {
  return (
    text
      // Bold + italic (combined **_text_**)
      .replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>")
      // Bold
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/__(.+?)__/g, "<strong>$1</strong>")
      // Italic
      .replace(/\*(.+?)\*/g, "<em>$1</em>")
      .replace(/_(.+?)_/g, "<em>$1</em>")
  );
}

/** Whether a link may point here. Everything not plainly allowed is refused. */
function isSafeUrl(url: string): boolean {
  if (/[\x00-\x20\x7f]/.test(url)) return false;
  if (!/^(?:https?:\/\/|mailto:)./i.test(url)) return false;
  try {
    return ["http:", "https:", "mailto:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

/** A link. `url` is raw and checked already; `label` is finished HTML. */
function anchor(url: string, label: string): string {
  return `<a class="md-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
}

/** `[text](url)` and bare web addresses, in escaped text. */
function links(text: string, finished: Finished): string {
  return (
    text
      // The address may hold one level of brackets, as Wikipedia's do.
      .replace(
        /(?<!!)\[([^[\]\n]+)\]\(([^\s()]*(?:\([^\s()]*\)[^\s()]*)*)\)/g,
        (whole, label: string, escapedUrl: string) => {
          const url = unescapeHtml(escapedUrl);
          return isSafeUrl(url) ? finished.hide("I", anchor(url, emphasis(label))) : whole;
        },
      )
      .replace(/(?<![A-Za-z0-9/])https?:\/\/(?:(?!&lt;|&gt;|&quot;)[^\s\x00\x01|]){1,2000}/gi, (match) => {
        // Punctuation after an address belongs to the sentence, not the address.
        let url = unescapeHtml(match);
        let rest = "";
        for (;;) {
          const last = url.slice(-1);
          const unbalanced = last === ")" && url.split(")").length > url.split("(").length;
          if (!/[.,;:!?*_'\]]/.test(last) && !unbalanced) break;
          rest = last + rest;
          url = url.slice(0, -1);
        }
        if (!isSafeUrl(url)) return match;
        return finished.hide("I", anchor(url, escapeHtml(url))) + escapeHtml(rest);
      })
  );
}

/** The cells of a `| a | b |` line. The outer pipes are optional; `\|` is a literal one. */
function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replace(/\\\|/g, "|"));
}

/** GitHub-style tables, in escaped text: a header line, a dashes line, then rows. */
function tables(text: string, finished: Finished): string {
  if (!text.includes("|")) return text;
  const lines = text.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const header = lines[i].includes("|") && lines[i + 1]?.includes("|") ? tableCells(lines[i]) : null;
    const dashes = header ? tableCells(lines[i + 1]) : [];
    if (!header || dashes.length !== header.length || !dashes.every((d) => /^:?-+:?$/.test(d))) {
      out.push(lines[i]);
      continue;
    }
    const align = dashes.map((d) =>
      d.endsWith(":") ? (d.startsWith(":") ? "center" : "right") : d.startsWith(":") ? "left" : "",
    );
    const row = (cells: string[], tag: "th" | "td") =>
      `<tr>${header
        .map((_, c) => {
          const style = align[c] ? ` style="text-align:${align[c]}"` : "";
          const cell = cells[c] ?? "";
          finished.edit(cell, (html) => html.replace(/\\\|/g, "|"));
          return `<${tag}${style}>${emphasis(cell)}</${tag}>`;
        })
        .join("")}</tr>`;
    const rows: string[] = [];
    let next = i + 2;
    while (next < lines.length && lines[next].includes("|")) rows.push(row(tableCells(lines[next++]), "td"));
    const html =
      `<div class="md-table"><table><thead>${row(header, "th")}</thead>` +
      `${rows.length ? `<tbody>${rows.join("")}</tbody>` : ""}</table></div>`;
    // Blank lines around it keep it out of the neighbouring paragraphs.
    out.push("", finished.hide("B", html), "");
    i = next - 1;
  }
  return out.join("\n");
}

/** One item of a list that has checklist boxes in it. */
function taskItem(line: string): string {
  const task = /^([ \t]*)[-*+] \[([ xX])\](?:\x01(\d+)\x01)?(?:\s+(.*))?$/.exec(line);
  if (!task) return `<li>${emphasis(line.replace(/^[-*+] /, ""))}</li>`;
  const [, indent, mark, lineNumber, text = ""] = task;
  const depth = Math.min(5, Math.floor(indent.replace(/\t/g, "  ").length / 2));
  const nested = depth > 0 ? ` style="margin-left:${depth * 1.5}em"` : "";
  const checked = mark === " " ? "" : " checked";
  const state = lineNumber === undefined ? " disabled" : ` data-task="${lineNumber}"`;
  return (
    `<li class="md-task"${nested}><label><input type="checkbox"${checked}${state} />` +
    `<span>${emphasis(text)}</span></label></li>`
  );
}

function renderPlain(raw: string): string {
  const finished = new Finished();

  // Code first, so nothing inside it is ever formatted
  let text = raw.replace(/```[\s\S]*?```/g, (match) => {
    const lang = match.match(/^```(\w*)/)?.[1] ?? "";
    const body = match.replace(/^```\w*\n?/, "").replace(/\n?```$/, "");
    return finished.hide(
      "B",
      `<pre><code class="language-${escapeHtml(lang)}">${escapeHtml(body)}</code></pre>`,
    );
  });

  // Escape HTML in the remaining text
  text = escapeHtml(text);

  // Inline code
  text = text.replace(/`(.+?)`/g, (_, code: string) => finished.hide("I", `<code>${code}</code>`));

  text = links(text, finished);
  text = tables(text, finished);

  // Headings
  text = text.replace(/^###### (.+)$/gm, "<h6>$1</h6>");
  text = text.replace(/^##### (.+)$/gm, "<h5>$1</h5>");
  text = text.replace(/^#### (.+)$/gm, "<h4>$1</h4>");
  text = text.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  text = text.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  text = text.replace(/^# (.+)$/gm, "<h1>$1</h1>");

  // Horizontal rule
  text = text.replace(/^(---|\*\*\*|___)\s*$/gm, "<hr />");

  // Blockquotes
  text = text.replace(/^&gt; (.+)$/gm, "<blockquote>$1</blockquote>");

  // Unordered lists; one with checklist boxes in it is a checklist
  text = text.replace(/((?:^(?:[-*+] |[ \t]+[-*+] \[[ xX]\](?=[\s\x01])).+\n?)+)/gm, (block) => {
    const lines = block.trimEnd().split("\n");
    if (lines.some((line) => TASK_START.test(line.replace(/\x01\d+\x01/, "")))) {
      const checklist = `<ul class="md-tasks">${lines.map(taskItem).join("")}</ul>`;
      return finished.hide("B", checklist) + (block.endsWith("\n") ? "\n" : "");
    }
    const items = lines
      .map((line) => `<li>${line.replace(/^[-*+] /, "")}</li>`)
      .join("");
    return `<ul>${items}</ul>`;
  });

  // Ordered lists
  text = text.replace(/((?:^\d+\. .+\n?)+)/gm, (block) => {
    const items = block
      .trim()
      .split("\n")
      .map((line) => `<li>${line.replace(/^\d+\. /, "")}</li>`)
      .join("");
    return `<ol>${items}</ol>`;
  });

  text = emphasis(text);

  // Paragraphs: split on blank lines, skip block elements
  const block = /^(?:<(h[1-6]|ul|ol|li|blockquote|pre|hr)|\x00B)/;
  text = text
    .split(/\n{2,}/)
    .map((chunk) => {
      const trimmed = chunk.trim();
      if (!trimmed) return "";
      if (block.test(trimmed)) return trimmed;
      return `<p>${trimmed.replace(/\n/g, "<br />")}</p>`;
    })
    .join("\n");

  return finished.restore(text);
}
