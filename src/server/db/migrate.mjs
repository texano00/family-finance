import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "..", "..", "..");
const migrationsDir = path.join(here, "migrations");
const configuredPath = process.env.DATABASE_PATH;
const databasePath = configuredPath
  ? path.isAbsolute(configuredPath)
    ? configuredPath
    : path.resolve(projectRoot, configuredPath)
  : path.join(projectRoot, "data", "app.sqlite");

fs.mkdirSync(path.dirname(databasePath), { recursive: true });
const sqlite = new Database(databasePath);
sqlite.pragma("foreign_keys = ON");
sqlite.pragma("busy_timeout = 5000");
sqlite.pragma("journal_mode = WAL");

sqlite.exec(
  "CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)"
);
const applied = new Set(
  sqlite
    .prepare("SELECT name FROM _migrations")
    .all()
    .map((row) => row.name)
);

const files = fs
  .readdirSync(migrationsDir)
  .filter((file) => file.endsWith(".sql"))
  .sort();

// Migrations that rebuild tables need foreign key enforcement disabled while the
// statement runs (SQLite ignores PRAGMA foreign_keys changes inside a transaction).
sqlite.pragma("foreign_keys = OFF");

for (const file of files) {
  if (applied.has(file)) continue;
  const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
  const run = sqlite.transaction(() => {
    sqlite.exec(sql);
    sqlite
      .prepare("INSERT INTO _migrations (name, applied_at) VALUES (?, ?)")
      .run(file, new Date().toISOString());
  });
  run();
  const violations = sqlite.pragma("foreign_key_check");
  if (violations.length > 0) {
    throw new Error(`foreign key check failed after ${file}: ${JSON.stringify(violations)}`);
  }
  console.log(`applied ${file}`);
}

sqlite.pragma("foreign_keys = ON");
sqlite.close();
console.log("migrations up to date");
