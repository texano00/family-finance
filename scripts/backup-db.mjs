import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

const databasePath = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "app.sqlite");
if (!fs.existsSync(databasePath)) {
  console.error(`Database not found at ${databasePath}`);
  process.exit(1);
}

const backupDir = path.join(path.dirname(databasePath), "backups");
fs.mkdirSync(backupDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const destination = path.join(backupDir, `personal-finance-${stamp}.sqlite`);

const source = new Database(databasePath, { readonly: true });
await source.backup(destination);
source.close();
console.log(`backup written to ${destination}`);
