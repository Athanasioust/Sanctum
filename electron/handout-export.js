// Handout export: render a handout's print view in a hidden window and save it
// as a PDF (Chromium's printToPDF) or a PNG (a full-page screenshot), wherever
// the DM chooses in a save dialog.
//
// Everything is drawn by the local Sanctum server's `/print/handout/<id>` page,
// so the file looks exactly like that page, fonts and images included. Nothing
// leaves the machine.

const { BrowserWindow, dialog, ipcMain, shell, app } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { t } = require("./i18n");

/** CSS width of the page the PNG is taken from; captured at 2x for crisp text. */
const PNG_WIDTH = 860;
const PNG_SCALE = 2;
/** Keeps the captured surface (CSS height x scale) under GPU texture limits. */
const PNG_MAX_CSS_HEIGHT = 8000;
const READY_TIMEOUT_MS = 15000;

/** Files written this session; the only ones the page may ask to reveal. */
const exportedFiles = new Set();

function safeFileName(title) {
  const cleaned = String(title || "")
    // Characters no common file system accepts, plus control characters.
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "")
    .slice(0, 80);
  return cleaned || "handout";
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Wait for the print page to say its images and fonts are in. */
async function waitUntilReady(contents) {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const state = await contents.executeJavaScript(
      "document.documentElement.dataset.printReady || ''",
      true,
    );
    if (state === "1") return;
    if (state === "missing") throw new Error("That handout no longer exists.");
    await delay(100);
  }
  throw new Error("The handout took too long to render.");
}

/** Wait for the page to lay out and paint after a size change. */
async function settle(contents) {
  await contents.executeJavaScript(
    "new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))",
    true,
  );
  await delay(150);
}

/**
 * How tall the picture should be in CSS pixels: down to the bottom of the
 * handout plus the page's own padding, so it ends where the parchment does
 * (the app shell's empty layers would otherwise add a dark band underneath).
 */
async function handoutHeight(contents) {
  const height = await contents.executeJavaScript(
    `(() => {
      const doc = document.querySelector(".handout-doc");
      const page = document.querySelector(".handout-print-page");
      if (!doc || !page) return document.documentElement.scrollHeight;
      const pad = parseFloat(getComputedStyle(page).paddingBottom) || 0;
      return Math.ceil(doc.getBoundingClientRect().bottom + window.scrollY + pad);
    })()`,
    true,
  );
  return Math.max(200, Math.min(Number(height) || 0, PNG_MAX_CSS_HEIGHT));
}

async function renderPng(contents) {
  // Zooming and widening the window together keeps the layout at PNG_WIDTH
  // CSS pixels while drawing it at PNG_SCALE, so text stays sharp when
  // Discord or a VTT scales the picture. The window is offscreen, so it can
  // be taller than any display. Measure only once the final width is in
  // place, since the text wraps differently until then.
  const win = BrowserWindow.fromWebContents(contents);
  contents.setZoomFactor(PNG_SCALE);
  win.setContentSize(PNG_WIDTH * PNG_SCALE, PNG_MAX_CSS_HEIGHT * PNG_SCALE);
  await settle(contents);
  const cssHeight = await handoutHeight(contents);
  win.setContentSize(PNG_WIDTH * PNG_SCALE, cssHeight * PNG_SCALE);
  await settle(contents);
  // Capture exactly the handout's rectangle rather than the whole surface.
  const image = await contents.capturePage({
    x: 0,
    y: 0,
    width: PNG_WIDTH * PNG_SCALE,
    height: cssHeight * PNG_SCALE,
  });
  if (image.isEmpty()) throw new Error("The handout image came out empty.");
  return image.toPNG();
}

function renderPdf(contents) {
  // Page size and margins come from the page's own @page rule.
  return contents.printToPDF({ printBackground: true, preferCSSPageSize: true });
}

/**
 * Load the handout's print view in a hidden window and hand it to `render` once
 * it has rendered. The window is always destroyed afterwards.
 * @template T
 * @param {string} baseUrl
 * @param {number} id
 * @param {(contents: Electron.WebContents) => Promise<T>} render
 * @returns {Promise<T>}
 */
async function withHandoutPage(baseUrl, id, dmCopy, render) {
  const win = new BrowserWindow({
    show: false,
    width: PNG_WIDTH,
    height: 1100,
    useContentSize: true,
    // Offscreen rendering always paints, so a window that is never shown can
    // still be captured (a hidden on-screen window produces no frames).
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, offscreen: true },
  });
  try {
    // The shared version has the `:::secret` passages removed by the server;
    // only the DM's own copy asks for them.
    await win.loadURL(`${baseUrl}/print/handout/${id}?capture=1${dmCopy ? "&copy=dm" : ""}`);
    await waitUntilReady(win.webContents);
    return await render(win.webContents);
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

/** The finished file's bytes plus the handout's title, without saving anything. */
function renderHandout(baseUrl, id, format, dmCopy = false) {
  return withHandoutPage(baseUrl, id, dmCopy, async (contents) => ({
    title: contents.getTitle(),
    data: format === "pdf" ? await renderPdf(contents) : await renderPng(contents),
  }));
}

/**
 * @param {{ baseUrl: string, parent: BrowserWindow | null, id: number, format: "pdf" | "png", dmCopy: boolean }} opts
 */
function exportHandout({ baseUrl, parent, id, format, dmCopy }) {
  return withHandoutPage(baseUrl, id, dmCopy, async (contents) => {
    const ext = format === "pdf" ? "pdf" : "png";
    const name = `${safeFileName(contents.getTitle())}${dmCopy ? " (DM)" : ""}`;
    const { canceled, filePath } = await dialog.showSaveDialog(parent ?? undefined, {
      defaultPath: path.join(app.getPath("downloads"), `${name}.${ext}`),
      filters: [
        format === "pdf"
          ? { name: "PDF", extensions: ["pdf"] }
          : { name: t("desktop.pngImage"), extensions: ["png"] },
      ],
    });
    if (canceled || !filePath) return { canceled: true };

    const data = format === "pdf" ? await renderPdf(contents) : await renderPng(contents);
    await fs.promises.writeFile(filePath, data);
    exportedFiles.add(filePath);
    return { path: filePath };
  });
}

/**
 * Wire the IPC calls the preload exposes. Only pages served by Sanctum's own
 * server may use them.
 * @param {{ getServerUrl: () => string | null, getMainWindow: () => BrowserWindow | null, log: (msg: string) => void }} deps
 */
function registerHandoutExport({ getServerUrl, getMainWindow, log }) {
  function fromSanctum(event) {
    const base = getServerUrl();
    if (!base) return false;
    try {
      return new URL(event.senderFrame?.url ?? "").origin === new URL(base).origin;
    } catch {
      return false;
    }
  }

  ipcMain.handle("sanctum:export-handout", async (event, args) => {
    if (!fromSanctum(event)) throw new Error("Not allowed.");
    const id = Number(args?.id);
    const format = args?.format;
    if (!Number.isInteger(id) || id <= 0) throw new Error("Invalid handout.");
    if (format !== "pdf" && format !== "png") throw new Error("Invalid format.");
    const dmCopy = args?.dmCopy === true;
    const parent = BrowserWindow.fromWebContents(event.sender) ?? getMainWindow();
    try {
      return await exportHandout({ baseUrl: getServerUrl(), parent, id, format, dmCopy });
    } catch (err) {
      log(`Handout export failed: ${err?.stack || err}`);
      throw err;
    }
  });

  ipcMain.handle("sanctum:show-exported-file", (event, filePath) => {
    if (!fromSanctum(event)) return false;
    if (typeof filePath !== "string" || !exportedFiles.has(filePath)) return false;
    shell.showItemInFolder(filePath);
    return true;
  });
}

module.exports = { registerHandoutExport, renderHandout, safeFileName };
