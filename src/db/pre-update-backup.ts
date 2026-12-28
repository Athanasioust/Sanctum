import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";

/**
 * The backup taken before a database update.
 *
 * Migrations change the DM's data, so a copy is made first whenever some are
 * waiting, whatever other backups the day already has. It runs before anything
 * is written, and a failure never stops the app: the caller reports it.
 */

/** Label stored with the backup. Settings shows it translated. */
export const preUpdateLabel = (version: string) => `Before update to ${version}`;

/**
 * Whether the database holds data from an older version: it already has tables,
 * and the newest migration it ran is older than the newest one shipped. Uses
 * the same comparison as Drizzle's migrator. A new, empty database is `false`.
 */
export function hasPendingMigrations(sqlite: Database.Database, migrationsDir: string): boolean {
  const names = sqlite
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'")
    .pluck()
    .all() as string[];
  if (!names.some((name) => name !== "__drizzle_migrations")) return false;

  const journal = JSON.parse(
    fs.readFileSync(path.join(migrationsDir, "meta", "_journal.json"), "utf8"),
  ) as { entries: { when: number }[] };
  const newest = Math.max(...journal.entries.map((e) => e.when));
  if (!names.includes("__drizzle_migrations")) return true;
  const last = sqlite.prepare("SELECT MAX(created_at) FROM __drizzle_migrations").pluck().get();
  return last === null || Number(last) < newest;
}

/**
 * Whether a file is a whole SQLite database: the right header, and as long as
 * that header says. A copy cut short by a full disk fails this. Read from the
 * bytes rather than opened, which would leave WAL sidecars in the folder.
 */
export function isCompleteDatabase(file: string): boolean {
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

/**
 * Copy the database into `backupsDir` and return the new file's name.
 *
 * `VACUUM INTO` reads through SQLite, so it includes everything still in the
 * write-ahead log and is one consistent snapshot even if another process has
 * the file open. It writes to a temporary name first: a file with the final
 * name is always a complete one. Throws if the copy can't be made.
 */
export function copyBeforeUpdate(
  sqlite: Database.Database,
  backupsDir: string,
  version: string,
): string {
  fs.mkdirSync(backupsDir, { recursive: true });
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  const day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  const stamp = `${day}-${now.toTimeString().slice(0, 8).replace(/:/g, "")}`;
  // Not "sanctum-<date>…": that prefix marks the daily backup, which is still
  // taken as usual on the same day.
  const base = `sanctum-before-${version}-${stamp}`;
  const partial = path.join(backupsDir, `${base}-${process.pid}.partial`);
  try {
    sqlite.prepare("VACUUM INTO ?").run(partial);
    if (!isCompleteDatabase(partial)) throw new Error("the copy is incomplete");
    let filename = `${base}.db`;
    for (let n = 2; fs.existsSync(path.join(backupsDir, filename)); n++) filename = `${base}-${n}.db`;
    fs.renameSync(partial, path.join(backupsDir, filename));
    return filename;
  } catch (err) {
    fs.rmSync(partial, { force: true });
    throw err;
  }
}
