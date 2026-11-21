import { beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../setup";
import { contextFor, seedFamily } from "../factory";
import { createRecurring, listRecurring, updateRecurring } from "@/server/services/recurring";
import { listExpenses } from "@/server/services/expenses";

let testDb: TestDatabase;

beforeEach(() => {
  testDb = createTestDatabase();
});

function input(family: ReturnType<typeof seedFamily>, overrides: Record<string, unknown> = {}) {
  const [ada, bob] = family.members;
  return {
    description: "Rent",
    amountMinor: 80000,
    payerMembershipId: ada.membershipId,
    participants: [ada.membershipId, bob.membershipId],
    split: { mode: "equal" },
    frequency: "monthly",
    startDate: "2030-01-01",
    endDate: "2030-03-01",
    ...overrides,
  };
}

describe("recurring expenses", () => {
  it("materializes exactly one occurrence per period", () => {
    const family = seedFamily(testDb.db);
    const result = createRecurring(
      testDb.db,
      contextFor(family.familyId, family.currency, family.members[0]),
      input(family)
    );
    expect(result.occurrences).toBe(3);
    const listed = listExpenses(testDb.db, family.familyId, { kind: "recurring" });
    expect(listed.total).toBe(3);
    expect(listed.expenses.map((expense) => expense.expenseDate).sort()).toEqual([
      "2030-01-01",
      "2030-02-01",
      "2030-03-01",
    ]);
  });

  it("regenerates only future occurrences on edit", () => {
    const family = seedFamily(testDb.db);
    const context = contextFor(family.familyId, family.currency, family.members[0]);
    const { groupId } = createRecurring(testDb.db, context, input(family));

    const result = updateRecurring(testDb.db, context, groupId, input(family, { amountMinor: 90000 }));
    expect(result.regenerated).toBe(3);

    const listed = listExpenses(testDb.db, family.familyId, { kind: "recurring" });
    expect(listed.expenses.every((expense) => expense.amountMinor === 90000)).toBe(true);
  });

  it("rejects an end date before the start", () => {
    const family = seedFamily(testDb.db);
    expect(() =>
      createRecurring(
        testDb.db,
        contextFor(family.familyId, family.currency, family.members[0]),
        input(family, { endDate: "2029-12-01" })
      )
    ).toThrow("END_BEFORE_START");
  });

  it("lists occurrence counts per group", () => {
    const family = seedFamily(testDb.db);
    createRecurring(
      testDb.db,
      contextFor(family.familyId, family.currency, family.members[0]),
      input(family)
    );
    const groups = listRecurring(testDb.db, family.familyId);
    expect(groups).toHaveLength(1);
    expect(groups[0].occurrences).toBe(3);
  });
});
