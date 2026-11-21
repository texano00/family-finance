import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const databasePath = path.join(os.tmpdir(), `pf-health-${process.pid}-${Date.now()}.sqlite`);
const migrationsDir = path.join(process.cwd(), "src", "server", "db", "migrations");

beforeAll(() => {
  const sqlite = new Database(databasePath);
  for (const file of fs.readdirSync(migrationsDir).filter((name) => name.endsWith(".sql"))) {
    sqlite.exec(fs.readFileSync(path.join(migrationsDir, file), "utf8"));
  }
  sqlite.close();
  process.env.DATABASE_PATH = databasePath;
});

afterAll(() => {
  for (const suffix of ["", "-wal", "-shm"]) {
    fs.rmSync(`${databasePath}${suffix}`, { force: true });
  }
});

describe("health endpoint", () => {
  it("reports ok when the database is readable", async () => {
    const { GET } = await import("@/app/api/health/route");
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({
      status: "ok",
      checks: { database: "ok" },
    });
  });
});
