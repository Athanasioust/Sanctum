/**
 * The calls the desktop shell's preload (`electron/preload.js`) exposes to
 * pages. Absent in a plain browser, where callers fall back to what a browser
 * can do on its own.
 */
export type DesktopExportResult = { path: string } | { canceled: true };

export type SanctumDesktop = {
  /** `dmCopy` keeps the `:::secret` passages; the default export removes them. */
  exportHandout: (
    id: number,
    format: "pdf" | "png",
    options?: { dmCopy?: boolean },
  ) => Promise<DesktopExportResult>;
  showExportedFile: (path: string) => Promise<boolean>;
};

export function desktopBridge(): SanctumDesktop | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { sanctumDesktop?: SanctumDesktop }).sanctumDesktop ?? null;
}
