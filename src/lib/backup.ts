import "server-only";
import fs from "node:fs";
import path from "node:path";
import { desc, eq } from "drizzle-orm";
import { db, sqlite } from "@/db";
import { isCompleteDatabase } from "@/db/pre-update-backup";
import { backups } from "@/db/schema";
import { ApiError } from "@/lib/api";
import { BACKUPS_DIR, DB_PATH, PENDING_RESTORE_PATH } from "@/lib/paths";

function timestamp() {
  const now = new Date();
  const date = now.toISOString().slice(0, 10);
  const time = now.toTimeString().slice(0, 8).replace(/:/g, "");
  return `${date}-${time}`;
}

/**
 * Resolve a stored backup filename to an absolute path, guaranteeing it stays
 * inside the backups directory. `basename` strips any directory components and
 * the containment check is defence-in-depth against path traversal.
 */
function backupFilePath(filePath: string): string {
  const resolved = path.join(BACKUPS_DIR, path.basename(filePath));
  const root = path.resolve(BACKUPS_DIR);
  if (resolved !== root && !path.resolve(resolved).startsWith(root + path.sep)) {
    throw new ApiError("Invalid backup path", 400);
  }
  return resolved;
}

/** Create a checkpointed snapshot of the database file. */
export async function createBackup(label = "Manual backup") {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  try {
    sqlite.pragma("wal_checkpoint(TRUNCATE)");
  } catch {
    // ignore checkpoint failures; copy is still usable
  }
  const filename = `sanctum-${timestamp()}.db`;
  fs.copyFileSync(DB_PATH, path.join(BACKUPS_DIR, filename));
  const [row] = await db.insert(backups).values({ filePath: filename, label }).returning();
  return row;
}

export async function listBackups() {
  return db.select().from(backups).orderBy(desc(backups.createdAt));
}

export async function deleteBackup(id: number) {
  const [row] = await db.select().from(backups).where(eq(backups.id, id));
  if (!row) throw new ApiError("Backup not found", 404);
  const file = backupFilePath(row.filePath);
  if (fs.existsSync(file)) fs.rmSync(file);
  await db.delete(backups).where(eq(backups.id, id));
}

/**
 * Restore a backup. A safety copy of the current state is taken first, and the
 * chosen backup is put in place at the next start, before the database opens
 * (see `applyPendingRestore` in src/db). The live file can't be swapped while
 * this process has it open: Windows locks its write-ahead log, and a leftover
 * log must never be replayed onto a different database.
 */
export async function restoreBackup(id: number) {
  const [row] = await db.select().from(backups).where(eq(backups.id, id));
  if (!row) throw new ApiError("Backup not found", 404);
  const source = backupFilePath(row.filePath);
  if (!fs.existsSync(source)) throw new ApiError("Backup file is missing", 410);
  if (!isCompleteDatabase(source)) throw new ApiError("This backup file is damaged", 422);

  // Safety snapshot of the current database before it is replaced.
  try {
    sqlite.pragma("wal_checkpoint(TRUNCATE)");
  } catch {
    /* ignore */
  }
  const safety = `sanctum-pre-restore-${timestamp()}.db`;
  fs.copyFileSync(DB_PATH, path.join(BACKUPS_DIR, safety));

  // Written under another name first, so a cut-short copy is never applied.
  const partial = `${PENDING_RESTORE_PATH}.partial`;
  fs.copyFileSync(source, partial);
  fs.renameSync(partial, PENDING_RESTORE_PATH);

  return { safetyBackup: safety };
}
