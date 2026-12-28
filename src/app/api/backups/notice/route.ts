import { apiRoute, json } from "@/lib/api";
import { clearPreUpdateBackupFailure, preUpdateBackupFailed } from "@/db";

/** Whether the copy made before a database update failed and the DM should know. */
export const GET = apiRoute(async () => json({ preUpdateBackupFailed: preUpdateBackupFailed() }));

/** The DM has read the notice. */
export const DELETE = apiRoute(async () => {
  clearPreUpdateBackupFailure();
  return json({ success: true });
});
