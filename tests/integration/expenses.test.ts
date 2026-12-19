import { beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../setup";
import { contextFor, seedFamily } from "../factory";
import {
  createExpense,
  deleteExpense,
  listExpenses,
  updateExpense,
} from "@/server/services/expenses";
import { getBalances } from "@/server/services/balances";
import { createRecurring } from "@/server/services/recurring";

let testDb: TestDatabase;

beforeEach(() => {
  testDb = createTestDatabase();
});

function setup() {
  const family = seedFamily(testDb.db, { members: ["Ada", "Bob", "Cara"] });
  return {
    family,
    context: contextFor(family.familyId, family.currency, family.members[0]),
  };
}

describe("expenses", () => {
  it("creates an equal split and lists it with shares", () => {
    const { family, context } = setup();
    const [ada, bob, cara] = family.members;
    createExpense(testDb.db, context, {
      description: "Groceries",
      amountMinor: 9000,
      expenseDate: "2026-01-10",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId, cara.membershipId],
      split: { mode: "equal" },
    });

    const result = listExpenses(testDb.db, family.familyId);
    expect(result.total).toBe(1);
    expect(result.expenses[0].shares.reduce((sum, share) => sum + share.shareMinor, 0)).toBe(9000);
  });

  it("supports custom amounts", () => {
    const { family, context } = setup();
    const [ada, bob] = family.members;
    createExpense(testDb.db, context, {
      description: "Custom",
      amountMinor: 10000,
      expenseDate: "2026-01-10",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
      split: {
        mode: "amounts",
        values: { [ada.membershipId]: 7000, [bob.membershipId]: 3000 },
      },
    });
    const balances = getBalances(testDb.db, family.familyId, family.currency);
    expect(balances.members.find((m) => m.displayName === "Ada")?.netMinor).toBe(3000);
    expect(balances.sumNetMinor).toBe(0);
  });

  it("rejects a split that does not sum to the amount", () => {
    const { family, context } = setup();
    const [ada, bob] = family.members;
    expect(() =>
      createExpense(testDb.db, context, {
        description: "Bad",
        amountMinor: 10000,
        expenseDate: "2026-01-10",
        payerMembershipId: ada.membershipId,
        participants: [ada.membershipId, bob.membershipId],
        split: { mode: "amounts", values: { [ada.membershipId]: 5000, [bob.membershipId]: 4000 } },
      })
    ).toThrow("SHARE_SUM_MISMATCH");
  });

  it("updates and deletes expenses, keeping balances consistent", () => {
    const { family, context } = setup();
    const [ada, bob] = family.members;
    const expenseId = createExpense(testDb.db, context, {
      description: "Update me",
      amountMinor: 10000,
      expenseDate: "2026-01-10",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
      split: { mode: "equal" },
    });

    updateExpense(testDb.db, context, expenseId, {
      description: "Updated",
      amountMinor: 20000,
      expenseDate: "2026-01-11",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
      split: { mode: "equal" },
    });
    expect(getBalances(testDb.db, family.familyId, family.currency).members[0].paidMinor).toBe(
      20000
    );

    deleteExpense(testDb.db, family.familyId, expenseId);
    const after = getBalances(testDb.db, family.familyId, family.currency);
    expect(after.members.every((member) => member.netMinor === 0)).toBe(true);
  });

  it("filters manually entered expenses separately from generated ones", () => {
    const { family, context } = setup();
    const [ada, bob] = family.members;
    createExpense(testDb.db, context, {
      description: "Manual",
      amountMinor: 1000,
      expenseDate: "2026-01-10",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
      split: { mode: "equal" },
    });
    createRecurring(testDb.db, context, {
      description: "Rent",
      amountMinor: 80000,
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
      split: { mode: "equal" },
      frequency: "monthly",
      startDate: "2030-01-01",
      endDate: "2030-02-01",
    });

    expect(listExpenses(testDb.db, family.familyId).total).toBe(3);
    const manual = listExpenses(testDb.db, family.familyId, { manualOnly: true });
    expect(manual.total).toBe(1);
    expect(manual.expenses[0].description).toBe("Manual");
  });

  it("only lets manually entered expenses be edited or deleted", () => {
    const { family, context } = setup();
    const [ada, bob] = family.members;
    createRecurring(testDb.db, context, {
      description: "Rent",
      amountMinor: 80000,
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
      split: { mode: "equal" },
      frequency: "monthly",
      startDate: "2030-01-01",
      endDate: "2030-01-01",
    });
    const generated = listExpenses(testDb.db, family.familyId, { kind: "recurring" }).expenses[0];
    const payload = {
      description: "Changed",
      amountMinor: 90000,
      expenseDate: "2030-01-01",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
      split: { mode: "equal" as const },
    };
    expect(() => updateExpense(testDb.db, context, generated.id, payload)).toThrow(
      "KIND_NOT_EDITABLE"
    );
    expect(() => deleteExpense(testDb.db, family.familyId, generated.id)).toThrow(
      "KIND_NOT_EDITABLE"
    );
  });

  it("rejects expenses for inactive participants", () => {
    const { context } = setup();
    expect(() =>
      createExpense(testDb.db, context, {
        description: "Ghost",
        amountMinor: 1000,
        expenseDate: "2026-01-10",
        payerMembershipId: "missing",
        participants: ["missing"],
        split: { mode: "equal" },
      })
    ).toThrow("PARTICIPANT_NOT_ACTIVE");
  });
});
