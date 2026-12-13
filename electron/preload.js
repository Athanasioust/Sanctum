// The only bridge between Sanctum's pages and the desktop shell.
//
// Pages run with context isolation and no Node access. This exposes a couple
// of narrow calls the browser can't make by itself (rendering a handout to a
// PDF or PNG file and showing the saved file), and nothing else. A page opened
// in a plain browser simply doesn't have `window.sanctumDesktop` and falls
// back to its browser behaviour.

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sanctumDesktop", {
  /**
   * Render a handout and save it. Resolves to `{ path }` once written, or
   * `{ canceled: true }` if the save dialog was dismissed.
   * @param {number} id
   * @param {"pdf" | "png"} format
   * @param {{ dmCopy?: boolean }} [options] dmCopy keeps the `:::secret` passages
   */
  exportHandout: (id, format, options) =>
    ipcRenderer.invoke("sanctum:export-handout", { id, format, dmCopy: options?.dmCopy === true }),
  /** Reveal a file this session exported in the system file manager. */
  showExportedFile: (filePath) => ipcRenderer.invoke("sanctum:show-exported-file", filePath),
});
