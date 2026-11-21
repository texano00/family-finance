import { beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../setup";
import { contextFor, seedFamily } from "../factory";
import { createExpense } from "@/server/services/expenses";
import { getBalances } from "@/server/services/balances";
import { memberships } from "@/server/db/schema";
import { eq } from "drizzle-orm";

let testDb: TestDatabase;

beforeEach(() => {
  testDb = createTestDatabase();
});

describe("balances", () => {
  it("computes paid, owed and net with a zero-sum invariant", () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob", "Cara"] });
    const [ada, bob, cara] = family.members;
    createExpense(testDb.db, contextFor(family.familyId, family.currency, ada), {
      description: "Groceries",
      amountMinor: 9000,
      expenseDate: "2026-01-10",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId, cara.membershipId],
      split: { mode: "equal" },
    });

    const balances = getBalances(testDb.db, family.familyId, family.currency);
    const byName = Object.fromEntries(balances.members.map((m) => [m.displayName, m]));
    expect(byName.Ada.netMinor).toBe(6000);
    expect(byName.Bob.netMinor).toBe(-3000);
    expect(byName.Cara.netMinor).toBe(-3000);
    expect(balances.sumNetMinor).toBe(0);
  });

  it("filters by date and kind", () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob"] });
    const [ada, bob] = family.members;
    const context = contextFor(family.familyId, family.currency, ada);
    createExpense(testDb.db, context, {
      description: "January",
      amountMinor: 1000,
      expenseDate: "2026-01-05",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
      split: { mode: "equal" },
    });
    createExpense(testDb.db, context, {
      description: "February",
      amountMinor: 2000,
      expenseDate: "2026-02-05",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
      split: { mode: "equal" },
    });

    const january = getBalances(testDb.db, family.familyId, family.currency, {
      from: "2026-01-01",
      to: "2026-01-31",
    });
    expect(january.members.find((m) => m.displayName === "Ada")?.paidMinor).toBe(1000);
    expect(january.sumNetMinor).toBe(0);
  });

  it("keeps historical shares after a member is removed", () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob"] });
    const [ada, bob] = family.members;
    createExpense(testDb.db, contextFor(family.familyId, family.currency, ada), {
      description: "Shared",
      amountMinor: 1000,
      expenseDate: "2026-01-05",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
      split: { mode: "equal" },
    });
    testDb.db
      .update(memberships)
      .set({ status: "removed", removedAt: new Date().toISOString() })
      .where(eq(memberships.id, bob.membershipId))
      .run();

    const balances = getBalances(testDb.db, family.familyId, family.currency);
    expect(balances.members.find((m) => m.displayName === "Bob")?.owedMinor).toBe(500);
    expect(balances.sumNetMinor).toBe(0);
  });
});
