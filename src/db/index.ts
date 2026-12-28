import "server-only";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { and, eq } from "drizzle-orm";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { BACKUPS_DIR, DATA_DIR, DB_PATH, MIGRATIONS_DIR, PENDING_RESTORE_PATH } from "@/lib/paths";
import { APP_VERSION } from "@/lib/changelog";
import { deleteOrphans } from "./owned";
import {
  copyBeforeUpdate,
  hasPendingMigrations,
  isCompleteDatabase,
  preUpdateLabel,
} from "./pre-update-backup";
import * as schema from "./schema";

type Db = BetterSQLite3Database<typeof schema>;

/** Today's date as used in backup filenames, YYYY-MM-DD. */
const backupDay = () => new Date().toISOString().slice(0, 10);

/** Backups taken today, by filename. */
function backupsForToday(): string[] {
  const today = backupDay();
  return fs
    .readdirSync(BACKUPS_DIR)
    .filter((f) => f.startsWith(`sanctum-${today}`) && f.endsWith(".db"));
}

/**
 * Create a dated snapshot of the database on startup if none exists for today.
 * Runs synchronously right after the connection opens (before any writes), so a
 * plain file copy of the checkpointed database is safe.
 */
function ensureDailyBackup(db: Db, sqlite: Database.Database) {
  try {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    if (backupsForToday().length > 0) return;

    sqlite.pragma("wal_checkpoint(TRUNCATE)");
    const stamp = `${backupDay()}-${new Date().toTimeString().slice(0, 8).replace(/:/g, "")}`;
    const filename = `sanctum-${stamp}.db`;
    fs.copyFileSync(DB_PATH, path.join(BACKUPS_DIR, filename));
    db.insert(schema.backups)
      .values({ filePath: filename, label: "Auto-backup (startup)" })
      .run();
  } catch (err) {
    console.error("[db] auto-backup failed:", err);
  }
}

const ORPHAN_CLEANUP_KEY = "ownedOrphansRemoved";

/**
 * One-time cleanup (1.5): until then, deleting a campaign left the spells,
 * spell slots and items of its characters and NPCs behind.
 *
 * Not a migration, because it deletes rows. It runs after the day's backup, and
 * only if there is a whole backup from today to go back to;
 * otherwise it waits for the next launch. It never stops the app from starting.
 */
function removeOldOrphans(db: Db) {
  try {
    const { appSettings } = schema;
    const done = db.select().from(appSettings).where(eq(appSettings.key, ORPHAN_CLEANUP_KEY)).get();
    if (done) return;
    if (!backupsForToday().some((f) => isCompleteDatabase(path.join(BACKUPS_DIR, f)))) {
      console.warn("[db] orphan cleanup postponed: no backup from today");
      return;
    }
    const removed = db.transaction(
      (tx) => {
        const count = deleteOrphans(tx);
        tx.insert(appSettings)
          .values({ key: ORPHAN_CLEANUP_KEY, value: String(count) })
          .onConflictDoNothing()
          .run();
        return count;
      },
      { behavior: "immediate" },
    );
    if (removed > 0) console.log(`[db] removed ${removed} rows left behind by deleted campaigns`);
  } catch (err) {
    console.error("[db] orphan cleanup failed:", err);
  }
}

/** What the sample campaign was called up to 1.5, and what it is called now. */
const OLD_SAMPLE_NAME = "The Lost Souls: Sample Campaign (you can delete this)";
const SAMPLE_NAME = "The Lost Souls (sample)";

/**
 * Give an already loaded sample campaign its shorter name (1.6). Only the
 * campaign Sanctum recorded as its sample, and only if the DM never renamed it.
 */
function renameSampleCampaign(db: Db) {
  try {
    const { appSettings, campaigns } = schema;
    const row = db.select().from(appSettings).where(eq(appSettings.key, "sampleCampaignId")).get();
    const id = Number(row?.value);
    if (!Number.isInteger(id) || id <= 0) return;
    db.update(campaigns)
      .set({ name: SAMPLE_NAME })
      .where(and(eq(campaigns.id, id), eq(campaigns.name, OLD_SAMPLE_NAME)))
      .run();
  } catch (err) {
    console.error("[db] could not rename the sample campaign:", err);
  }
}

/** app_settings key: the version whose pre-update backup failed, until dismissed. */
const PRE_UPDATE_BACKUP_FAILED_KEY = "preUpdateBackupFailed";

/** The same fact in memory, for when the disk is too full to write even that. */
const globalForNotice = globalThis as unknown as { __sanctumPreUpdateBackupFailed?: boolean };

export function preUpdateBackupFailed(): boolean {
  if (globalForNotice.__sanctumPreUpdateBackupFailed) return true;
  const { appSettings } = schema;
  return !!db
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, PRE_UPDATE_BACKUP_FAILED_KEY))
    .get();
}

export function clearPreUpdateBackupFailure(): void {
  globalForNotice.__sanctumPreUpdateBackupFailed = false;
  const { appSettings } = schema;
  db.delete(appSettings).where(eq(appSettings.key, PRE_UPDATE_BACKUP_FAILED_KEY)).run();
}

/**
 * Copy the database before migrations change it. Returns the copy's filename,
 * null when nothing is pending, or "failed" (a full disk, for example): the
 * update still goes ahead so the DM isn't locked out, and the app says so.
 */
function backUpBeforeUpdate(sqlite: Database.Database): string | null | "failed" {
  try {
    if (!hasPendingMigrations(sqlite, MIGRATIONS_DIR)) return null;
    const filename = copyBeforeUpdate(sqlite, BACKUPS_DIR, APP_VERSION);
    console.log(`[db] saved ${filename} before updating the database`);
    return filename;
  } catch (err) {
    console.error("[db] backup before the database update failed:", err);
    return "failed";
  }
}

/** List the pre-update copy in Settings, or note that it couldn't be made. */
function recordPreUpdateBackup(db: Db, result: string | null | "failed") {
  if (result === null) return;
  try {
    if (result === "failed") {
      globalForNotice.__sanctumPreUpdateBackupFailed = true;
      const value = APP_VERSION;
      db.insert(schema.appSettings)
        .values({ key: PRE_UPDATE_BACKUP_FAILED_KEY, value })
        .onConflictDoUpdate({ target: schema.appSettings.key, set: { value, updatedAt: new Date() } })
        .run();
    } else {
      db.insert(schema.backups)
        .values({ filePath: result, label: preUpdateLabel(APP_VERSION) })
        .run();
    }
  } catch (err) {
    console.error("[db] could not record the backup made before the update:", err);
  }
}

/**
 * Put a backup the DM chose to restore in place, before the database is opened.
 * The old write-ahead log goes first: it belongs to the replaced database.
 */
function applyPendingRestore() {
  try {
    if (!fs.existsSync(PENDING_RESTORE_PATH)) return;
    if (!isCompleteDatabase(PENDING_RESTORE_PATH)) {
      console.error("[db] the backup waiting to be restored is damaged; keeping the current data");
      fs.rmSync(PENDING_RESTORE_PATH, { force: true });
      return;
    }
    for (const sidecar of [`${DB_PATH}-wal`, `${DB_PATH}-shm`]) fs.rmSync(sidecar, { force: true });
    fs.renameSync(PENDING_RESTORE_PATH, DB_PATH);
    console.log("[db] restored the chosen backup");
  } catch (err) {
    console.error("[db] could not restore the chosen backup:", err);
  }
}

function createDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  applyPendingRestore();

  let sqlite: Database.Database;
  try {
    sqlite = new Database(DB_PATH);
    sqlite.pragma("journal_mode = WAL");
    // Enforce foreign-key constraints (off by default in SQLite).
    sqlite.pragma("foreign_keys = ON");
    // Touch the header so a corrupted/non-database file fails fast and clearly.
    sqlite.pragma("user_version");
  } catch (err) {
    console.error(
      `[db] Could not open the database at ${DB_PATH}. The file may be corrupted or ` +
        `inaccessible. Restore a snapshot from the "backups" folder, or move/delete the ` +
        `file to start a fresh database.`,
      err,
    );
    throw err;
  }

  const db = drizzle(sqlite, { schema });

  // Auto-apply migrations on first connection so the local-first app is always
  // ready without a manual migrate step.
  if (fs.existsSync(MIGRATIONS_DIR)) {
    const preUpdate = backUpBeforeUpdate(sqlite);
    try {
      migrate(db, { migrationsFolder: MIGRATIONS_DIR });
    } catch (err) {
      console.error("[db] auto-migration failed:", err);
      // The copy matters most now, so it still has to show up in Settings.
      recordPreUpdateBackup(db, preUpdate);
      return { db, sqlite };
    }
    recordPreUpdateBackup(db, preUpdate);
    try {
      ensureDailyBackup(db, sqlite);
      removeOldOrphans(db);
      renameSampleCampaign(db);
    } catch (err) {
      console.error("[db] startup tasks failed:", err);
    }
  }

  return { db, sqlite };
}

// Reuse a single connection across hot reloads in development.
const globalForDb = globalThis as unknown as {
  __sanctumDb?: ReturnType<typeof createDb>;
};

const instance = globalForDb.__sanctumDb ?? createDb();
if (process.env.NODE_ENV !== "production") {
  globalForDb.__sanctumDb = instance;
}

export const db = instance.db;
export const sqlite = instance.sqlite;
export { schema };
