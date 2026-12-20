import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";

const migrationsDir = path.join(process.cwd(), "src", "server", "db", "migrations");

function readMigration(name: string): string {
  return fs.readFileSync(path.join(migrationsDir, name), "utf8");
}

describe("0007 unipolmove migration", () => {
  it("rebuilds expenses without losing rows, shares or foreign keys", () => {
    const sqlite = new Database(":memory:");
    sqlite.pragma("foreign_keys = ON");
    for (const file of [
      "0001_init.sql",
      "0002_add_user_language.sql",
      "0003_mortgage_interest_share.sql",
      "0004_incomes_and_enipenitude.sql",
      "0005_income_kind.sql",
      "0006_coopalleanza_integration.sql",
    ]) {
      sqlite.exec(readMigration(file));
    }

    const now = "2026-12-20T10:00:00.000Z";
    sqlite
      .prepare("INSERT INTO users (id, email, display_name, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run("u1", "ada@example.com", "Ada", "hash", now, now);
    sqlite
      .prepare("INSERT INTO families (id, name, currency, created_by_user_id, created_at) VALUES (?, ?, ?, ?, ?)")
      .run("f1", "Family", "EUR", "u1", now);
    sqlite
      .prepare("INSERT INTO memberships (id, family_id, user_id, role, status, joined_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run("m1", "f1", "u1", "admin", "active", now);
    sqlite
      .prepare(
        `INSERT INTO expenses (id, family_id, kind, description, amount_minor, currency, expense_date,
          payer_membership_id, source, origin, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run("e1", "f1", "one_time", "Eni bill", 1234, "EUR", "2026-11-07", "m1", "enipenitude", "enipenitude", now, now);
    sqlite
      .prepare("INSERT INTO expense_shares (id, expense_id, membership_id, share_minor) VALUES (?, ?, ?, ?)")
      .run("s1", "e1", "m1", 1234);

    sqlite.exec(readMigration("0007_unipolmove_integration.sql"));

    const expense = sqlite
      .prepare("SELECT description, amount_minor, origin FROM expenses WHERE id = ?")
      .get("e1") as { description: string; amount_minor: number; origin: string };
    expect(expense).toEqual({ description: "Eni bill", amount_minor: 1234, origin: "enipenitude" });
    expect(sqlite.prepare("SELECT COUNT(*) AS c FROM expense_shares").get()).toEqual({ c: 1 });
    expect(sqlite.pragma("foreign_key_check")).toEqual([]);

    sqlite
      .prepare(
        `INSERT INTO expenses (id, family_id, kind, description, amount_minor, currency, expense_date,
          payer_membership_id, origin, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run("e2", "f1", "one_time", "UnipolMove", 3810, "EUR", "2026-11-30", "m1", "unipolmove", now, now);
    expect(
      (sqlite.prepare("SELECT origin FROM expenses WHERE id = ?").get("e2") as { origin: string })
        .origin
    ).toBe("unipolmove");

    expect(() =>
      sqlite
        .prepare(
          `INSERT INTO expenses (id, family_id, kind, description, amount_minor, currency, expense_date,
            payer_membership_id, origin, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run("e3", "f1", "one_time", "Bogus", 100, "EUR", "2026-11-30", "m1", "bogus", now, now)
    ).toThrow();

    sqlite.prepare("DELETE FROM expenses WHERE id = ?").run("e1");
    expect(
      sqlite.prepare("SELECT COUNT(*) AS c FROM expense_shares WHERE expense_id = ?").get("e1")
    ).toEqual({ c: 0 });
    sqlite.close();
  });
});
