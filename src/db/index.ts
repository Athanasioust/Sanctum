import "server-only";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { BACKUPS_DIR, DATA_DIR, DB_PATH, MIGRATIONS_DIR } from "@/lib/paths";
import { deleteOrphans } from "./owned";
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

/**
 * Whether a file is a whole SQLite database: the right header, and as long as
 * that header says. A copy cut short by a full disk fails this. Read from the
 * bytes rather than opened, which would leave WAL sidecars in the folder.
 */
function isCompleteDatabase(file: string): boolean {
  const header = Buffer.alloc(100);
  const fd = fs.openSync(file, "r");
  try {
    if (fs.readSync(fd, header, 0, 100, 0) < 100) return false;
    if (header.toString("latin1", 0, 16) !== "SQLite format 3\0") return false;
    const rawPageSize = header.readUInt16BE(16);
    const pageSize = rawPageSize === 1 ? 65536 : rawPageSize;
    const pages = header.readUInt32BE(28);
    return pages > 0 && fs.fstatSync(fd).size >= pages * pageSize;
  } finally {
    fs.closeSync(fd);
  }
}

const ORPHAN_CLEANUP_KEY = "ownedOrphansRemoved";

/**
 * One-time cleanup (1.5): until then, deleting a campaign left the spells,
 * spell slots and items of its characters and NPCs behind.
 *
 * Not a migration, because migrations run before the day's backup exists. This
 * runs after it, and only if there is a whole backup from today to go back to;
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

function createDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });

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
    try {
      migrate(db, { migrationsFolder: MIGRATIONS_DIR });
      ensureDailyBackup(db, sqlite);
      removeOldOrphans(db);
    } catch (err) {
      console.error("[db] auto-migration failed:", err);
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
