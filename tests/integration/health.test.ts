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
    const body = await response.json();
    expect(body).toMatchObject({ status: "ok", checks: { database: "ok" } });
    expect(typeof body.version.version).toBe("string");
  });

  it("reports the build identity baked into the image", async () => {
    const previous = {
      APP_VERSION: process.env.APP_VERSION,
      GIT_COMMIT: process.env.GIT_COMMIT,
      BUILD_TIME: process.env.BUILD_TIME,
    };
    process.env.APP_VERSION = "1.2.3";
    process.env.GIT_COMMIT = "abcdef1234567890";
    process.env.BUILD_TIME = "2026-11-25T21:00:00Z";
    try {
      const { GET } = await import("@/app/api/health/route");
      const body = await (await GET()).json();
      expect(body.version).toEqual({
        version: "1.2.3",
        commit: "abcdef1234567890",
        shortCommit: "abcdef1",
        buildTime: "2026-11-25T21:00:00Z",
        origin: "image",
      });
    } finally {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
