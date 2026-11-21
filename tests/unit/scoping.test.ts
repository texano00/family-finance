import { beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../setup";
import { contextFor, seedFamily } from "../factory";
import { createExpense, getExpense } from "@/server/services/expenses";
import { assertActiveMembership } from "@/server/repositories/scoped";

let testDb: TestDatabase;

beforeEach(() => {
  testDb = createTestDatabase();
});

describe("household scoping", () => {
  it("hides another family's expense as not found", () => {
    const first = seedFamily(testDb.db, { familyName: "First" });
    const second = seedFamily(testDb.db, { familyName: "Second" });
    const expenseId = createExpense(
      testDb.db,
      contextFor(first.familyId, first.currency, first.members[0]),
      {
        description: "Private",
        amountMinor: 1000,
        expenseDate: "2026-01-05",
        payerMembershipId: first.members[0].membershipId,
        participants: [first.members[0].membershipId],
        split: { mode: "equal" },
      }
    );

    expect(() => getExpense(testDb.db, second.familyId, expenseId)).toThrow("NOT_FOUND");
  });

  it("rejects a payer that does not belong to the household", () => {
    const first = seedFamily(testDb.db);
    const second = seedFamily(testDb.db);
    expect(() =>
      assertActiveMembership(testDb.db, first.familyId, second.members[0].membershipId)
    ).toThrow("PARTICIPANT_NOT_ACTIVE");
  });

  it("rejects creating an expense with a participant from another family", () => {
    const first = seedFamily(testDb.db);
    const second = seedFamily(testDb.db);
    expect(() =>
      createExpense(testDb.db, contextFor(first.familyId, first.currency, first.members[0]), {
        description: "Cross",
        amountMinor: 1000,
        expenseDate: "2026-01-05",
        payerMembershipId: first.members[0].membershipId,
        participants: [second.members[0].membershipId],
        split: { mode: "equal" },
      })
    ).toThrow();
  });
});
