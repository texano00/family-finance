import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

export type AppDatabase = ReturnType<typeof drizzle<typeof schema>>;

/** The standalone server runs with its own cwd; relative paths must resolve to the repo root. */
function projectRoot(): string {
  let directory = process.cwd();
  for (let depth = 0; depth < 5; depth += 1) {
    if (fs.existsSync(path.join(directory, "src", "server", "db", "schema.ts"))) {
      return directory;
    }
    const parent = path.dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  return process.cwd();
}

export function resolveDatabasePath(): string {
  const configured = process.env.DATABASE_PATH;
  if (!configured) return path.join(projectRoot(), "data", "app.sqlite");
  return path.isAbsolute(configured) ? configured : path.resolve(projectRoot(), configured);
}

export function createDatabase(databasePath: string) {
  if (databasePath !== ":memory:") {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  }
  const sqlite = new Database(databasePath);
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  if (databasePath !== ":memory:") {
    sqlite.pragma("journal_mode = WAL");
  }
  return { sqlite, db: drizzle(sqlite, { schema }) };
}

let cached: { sqlite: Database.Database; db: AppDatabase } | null = null;

export function getDatabase() {
  if (!cached) {
    cached = createDatabase(resolveDatabasePath());
  }
  return cached;
}

export function getDb(): AppDatabase {
  return getDatabase().db;
}

export function getSqlite(): Database.Database {
  return getDatabase().sqlite;
}
