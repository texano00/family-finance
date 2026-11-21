import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";

const databasePath = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "app.sqlite");
fs.mkdirSync(path.dirname(databasePath), { recursive: true });
const db = new Database(databasePath);
db.pragma("foreign_keys = ON");

const hasUsers = db
  .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'")
  .get();
if (!hasUsers) {
  console.error("Schema missing. Run `npm run db:migrate` first.");
  process.exit(1);
}

const existing = db.prepare("SELECT COUNT(*) AS count FROM families").get();
if (Number(existing.count) > 0) {
  console.log("Database already has families; seeding skipped.");
  process.exit(0);
}

const now = new Date().toISOString();
const familyId = randomUUID();
const members = ["Ada", "Bob", "Cara", "Dan", "Eve"].map((name, index) => ({
  userId: randomUUID(),
  membershipId: randomUUID(),
  name,
  email: `demo-${index + 1}@example.com`,
}));

const insertUser = db.prepare(
  "INSERT INTO users (id, email, display_name, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
);
const insertMembership = db.prepare(
  "INSERT INTO memberships (id, family_id, user_id, role, status, joined_at) VALUES (?, ?, ?, ?, 'active', ?)"
);
const insertFamily = db.prepare(
  "INSERT INTO families (id, name, currency, created_by_user_id, created_at) VALUES (?, ?, ?, ?, ?)"
);
const insertExpense = db.prepare(
  `INSERT INTO expenses (id, family_id, kind, description, amount_minor, currency, expense_date,
    payer_membership_id, payer_outlay_minor, created_at, updated_at)
   VALUES (?, ?, 'one_time', ?, ?, 'EUR', ?, ?, ?, ?, ?)`
);
const insertShare = db.prepare(
  "INSERT INTO expense_shares (id, expense_id, membership_id, share_minor) VALUES (?, ?, ?, ?)"
);

const seed = db.transaction(() => {
  insertFamily.run(familyId, "Demo family", "EUR", members[0].userId, now);
  for (const member of members) {
    insertUser.run(member.userId, member.email, member.name, "not-a-real-hash", now, now);
    insertMembership.run(
      member.membershipId,
      familyId,
      member.userId,
      member === members[0] ? "admin" : "member",
      now
    );
  }

  const descriptions = ["Groceries", "Utilities", "Rent", "Fuel", "Dining out", "Repairs"];
  for (let index = 0; index < 5000; index += 1) {
    const expenseId = randomUUID();
    const payer = members[index % members.length];
    const amount = 500 + ((index * 37) % 19500);
    const date = new Date(Date.now() - (index % 365) * 86_400_000).toISOString().slice(0, 10);
    insertExpense.run(
      expenseId,
      familyId,
      descriptions[index % descriptions.length],
      amount,
      date,
      payer.membershipId,
      amount,
      now,
      now
    );
    const base = Math.floor(amount / members.length);
    let remainder = amount - base * members.length;
    for (const member of members) {
      const share = base + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
      insertShare.run(randomUUID(), expenseId, member.membershipId, share);
    }
  }
});

seed();
db.close();
console.log("Seeded demo family with 5 members and 5,000 expenses.");
console.log("Passwords are not set for demo users; use invitations to create real accounts.");
