/**
 * `npm run i18n:check`: fails when the interface can't be fully translated.
 *
 *   1. Every dictionary has exactly the English keys, none empty.
 *   2. A text uses the same {placeholders} in every language.
 *   3. No em dashes in any language (house style).
 *   4. Components contain no hardcoded interface text, and errors the API
 *      sends are dictionary keys.
 *
 * Needs only TypeScript, which the project already uses to build.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DICTIONARIES = path.join(ROOT, "src", "lib", "i18n", "dictionaries");

/** Whole files that are English on purpose. */
const ENGLISH_FILES = {
  "src/components/shared/rules-reference.tsx": "SRD rules text; its headings are translated",
};

/** Texts that are the same in every language, or that nobody ever reads. */
const ENGLISH_TEXTS = new Map([
  ["Sanctum", "the app's name"],
  ...["HP", "XP", "PP", "GP", "EP", "SP", "CP"].map((s) => [s, "game shorthand"]),
  ["{0} ft", "a unit"],
  ["{0} ({1} XP)", "game shorthand"],
  ["{0}{1} XP", "game shorthand"],
  ["CR {0} · ", "game shorthand"],
  ["· {0} XP · {1}", "game shorthand"],
  ["d{0} + CON {1}", "game shorthand"],
  ["Wizard", "example class name, English like all classes"],
  ["School of Evocation", "example subclass name"],
  ["https://…", "example address"],
  ["[{0}](https://example.com)", "Markdown syntax being shown"],
  ["Esc", "key cap"],
  ["Ctrl K", "key cap"],
  ["Backspace", "key name for the code"],
  ["Instantaneous", "SRD spell duration, stored with the spell"],
  ["Deadly", "a difficulty as stored; shown through difficultyKey"],
  ["copy failed", "internal error, replaced by a translated toast"],
]);

/** JSX attributes and object properties whose text a person reads or hears. */
const READ_ATTRIBUTE =
  /^(title|placeholder|alt|label|description|hint|heading|subtitle|message|note|summary|tooltip|error|text|body|trigger|empty)$|^aria-(label|description|roledescription|valuetext)$|(Label|Title|Placeholder|Hint|Text|Message)$/;
const CODE_ATTRIBUTE =
  /className$|^(style|d|viewBox|accept|variant|size|key|transform|points|sizes|href|src|type|id|htmlFor|role|side|align|target|rel|deleteKeyCode)$|^data-/i;
const CODE_CALL =
  /^(cn|cva|clsx|t|t\.n|term|format|require|JSON\.stringify|console\.\w+|classList.*|.*\.(querySelector\w*|closest|includes|startsWith|endsWith|split|join|replace|getItem|setItem|matches|addEventListener|getContext|get|set))$/;

const problems = [];
const report = (where, what) => problems.push(`${where}: ${what}`);

/* ------------------------------ dictionaries ----------------------------- */

const readDictionary = (file) => JSON.parse(fs.readFileSync(path.join(DICTIONARIES, file), "utf8"));
const placeholders = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join(" ");

const english = readDictionary("en.json");
const files = fs.readdirSync(DICTIONARIES).filter((f) => f.endsWith(".json"));
for (const file of files) {
  const dictionary = readDictionary(file);
  for (const [key, text] of Object.entries(english)) {
    const own = dictionary[key];
    if (own === undefined) report(file, `missing "${key}"`);
    else if (typeof own !== "string" || !own.trim()) report(file, `"${key}" is empty`);
    else if (placeholders(own) !== placeholders(text)) {
      report(file, `"${key}" has ${placeholders(own) || "no placeholders"}, English has ${placeholders(text) || "none"}`);
    }
  }
  for (const [key, text] of Object.entries(dictionary)) {
    if (!(key in english)) report(file, `extra "${key}"`);
    if (String(text).includes("\u2014")) report(file, `"${key}" has an em dash`);
  }
}

const locales = fs.readFileSync(path.join(ROOT, "src/lib/i18n/locales.ts"), "utf8");
for (const file of files) {
  if (!locales.includes(`code: "${path.basename(file, ".json")}"`)) report(file, "is not in locales.ts");
}

/* ------------------------------ source files ----------------------------- */

function sourceFiles(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const name = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(name);
    return /\.tsx?$/.test(name) && !name.endsWith(".d.ts") ? [name] : [];
  });
}

const hasWord = (s) => /\p{L}{2,}/u.test(s.replace(/&\w+;/g, "").replace(/\{\d+\}/g, " "));
/** Starts with a capital or has two words in a row: prose rather than an identifier. */
const looksWritten = (s) => /^[^a-z]*[A-Z][a-z]/.test(s) || /[A-Za-z]{2,}[^A-Za-z-]* [^ ]*[A-Za-z]{2,}/.test(s);
const isString = (n) => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n);

/** A template or JSX run with its expressions as {0}, {1}. */
function templateText(node) {
  return node.head.text + node.templateSpans.map((s, i) => `{${i}}${s.literal.text}`).join("");
}

function isCode(node) {
  const parent = node.parent;
  if (
    ts.isExpressionStatement(parent) ||
    ts.isCaseClause(parent) ||
    ts.isElementAccessExpression(parent) ||
    (ts.isPropertyAssignment(parent) && parent.name === node) ||
    (ts.isBinaryExpression(parent) && /^(===|!==|==|!=|in)$/.test(parent.operatorToken.getText()))
  ) {
    return true;
  }
  for (let p = parent; p; p = p.parent) {
    if (ts.isJsxAttribute(p)) return CODE_ATTRIBUTE.test(p.name.getText());
    if (ts.isPropertyAssignment(p) && CODE_ATTRIBUTE.test(p.name.getText())) return true;
    if (ts.isCallExpression(p) && CODE_CALL.test(p.expression.getText())) return true;
    if (ts.isNewExpression(p) && /(Event|RegExp)$/.test(p.expression.getText())) return true;
    // Thrown at a programmer, not shown: hooks used outside their provider.
    if (ts.isNewExpression(p) && ts.isIfStatement(p.parent.parent) && /^use[A-Z]/.test(node.text ?? "")) return true;
    if (ts.isJsxElement(p) || ts.isBlock(p) || ts.isSourceFile(p)) return false;
  }
  return false;
}

/** Whether a string sits where the page shows it: as a child, or in a readable attribute. */
function isShown(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isJsxAttribute(p)) return READ_ATTRIBUTE.test(p.name.getText());
    if (ts.isJsxExpression(p) && !ts.isJsxAttribute(p.parent)) return true;
    if (ts.isPropertyAssignment(p)) return READ_ATTRIBUTE.test(p.name.getText());
    if (ts.isCallExpression(p) || ts.isBlock(p) || ts.isSourceFile(p)) return false;
  }
  return false;
}

/** CSS, URLs, markup and class lists that only look like prose. */
const isMarkup = (s) =>
  /^[<(]|^\/|^\{0\}[/?=]|^\{0\}(px|ms|deg|%)$|;|^[a-z0-9-]+( [a-z0-9:/.[\]-]+)*$/.test(s) && !/^[A-Z]/.test(s);

function checkComponent(file, source) {
  const found = (node, text) => {
    const clean = text.replace(/\s+/g, " ");
    if (!hasWord(clean) || clean in english || ENGLISH_TEXTS.has(clean) || ENGLISH_TEXTS.has(clean.trim())) return;
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    report(`${file}:${line + 1}`, `hardcoded text "${clean.trim().slice(0, 80)}"`);
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isTypeNode(node) && !ts.isExpressionWithTypeArguments(node)) return;
    if (ts.isJsxText(node)) {
      if (node.text.trim()) {
        // Judge "CR {cr} ·" as a whole, the way it is read.
        let i = 0;
        const run = node.parent.children
          .filter((c) => ts.isJsxText(c) || (ts.isJsxExpression(c) && c.expression))
          .map((c) => (ts.isJsxText(c) ? c.text : isString(c.expression) ? c.expression.text : `{${i++}}`))
          .join("")
          .replace(/\s+/g, " ")
          .trim();
        if (!ENGLISH_TEXTS.has(run)) found(node, node.text.trim());
      }
    } else if (isString(node)) {
      if (!isCode(node) && (isShown(node) || (looksWritten(node.text) && !isMarkup(node.text)))) found(node, node.text);
    } else if (ts.isTemplateExpression(node)) {
      const text = templateText(node);
      if (!isCode(node) && !isMarkup(text) && (isShown(node) || looksWritten(text.replace(/\{\d+\}/g, "Xx")))) {
        found(node, text);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

/** In plain modules: what an ApiError, a FirewallError or a form check says must be a key. */
function checkMessages(file, source) {
  const visit = (node) => {
    let message;
    if (ts.isNewExpression(node) && /^(ApiError|FirewallError)$/.test(node.expression.getText())) {
      message = node.arguments?.[0];
    } else if (ts.isCallExpression(node) && file === "src/lib/validators.ts" && ts.isPropertyAccessExpression(node.expression)) {
      if (/^(min|max|regex|refine)$/.test(node.expression.name.text)) message = node.arguments[1];
    } else if (ts.isCallExpression(node) && /^toast(\.\w+)?$/.test(node.expression.getText())) {
      message = node.arguments[0];
    }
    if (message && isString(message) && !(message.text in english) && !TECHNICAL_ERRORS.has(message.text)) {
      const { line } = source.getLineAndCharacterOfPosition(message.getStart(source));
      report(`${file}:${line + 1}`, `"${message.text}" is not a dictionary key`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

/** Answers to requests the app itself never sends; only a script would see them. */
const TECHNICAL_ERRORS = new Set([
  "campaignId is required",
  "Unknown upload kind",
  "Unsupported image type",
  "Bad fog key",
  "Fog changed; render again",
  "Render is too large",
  "Expected a file upload",
  "Nothing to update",
  "Invalid backup path",
  "Leaflet files are missing; run `npm run build` again",
]);

for (const file of sourceFiles("src")) {
  const text = fs.readFileSync(path.join(ROOT, file), "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  if (file.endsWith(".tsx") && !(file in ENGLISH_FILES)) checkComponent(file, source);
  checkMessages(file, source);
}

// The desktop shell is plain JavaScript, so the type checker never sees its keys.
for (const file of fs.readdirSync(path.join(ROOT, "electron")).filter((f) => f.endsWith(".js"))) {
  const text = fs.readFileSync(path.join(ROOT, "electron", file), "utf8");
  for (const [, key] of text.matchAll(/\bt\(\s*"([^"]+)"/g)) {
    if (!(key in english)) report(`electron/${file}`, `"${key}" is not a dictionary key`);
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`\n[i18n] ${problems.length} problem${problems.length === 1 ? "" : "s"} found.`);
  console.error("Move the text into src/lib/i18n/dictionaries, or explain it in scripts/check-translations.mjs.");
  process.exit(1);
}
console.log(`[i18n] ${files.length} languages, ${Object.keys(english).length} texts each, nothing hardcoded.`);
