import { beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../setup";
import { contextFor, seedFamily } from "../factory";
import { cancelIncome, createIncome, listIncomes, updateIncome } from "@/server/services/income";
import { getBalances } from "@/server/services/balances";
import { getDashboard } from "@/server/services/dashboard";
import { listExpenses } from "@/server/services/expenses";

let testDb: TestDatabase;

beforeEach(() => {
  testDb = createTestDatabase();
});

function input(family: ReturnType<typeof seedFamily>, overrides: Record<string, unknown> = {}) {
  const ada = family.members[0];
  return {
    description: "State bonus",
    amountMinor: 30000,
    receiverMembershipId: ada.membershipId,
    participants: family.members.map((member) => member.membershipId),
    split: { mode: "equal" },
    frequency: "monthly",
    startDate: "2026-01-01",
    endDate: "2026-03-01",
    ...overrides,
  };
}

describe("recurring income", () => {
  it("materializes occurrences and credits the whole family keeping balances at zero", () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob", "Cara"] });
    const context = contextFor(family.familyId, family.currency, family.members[0]);
    const result = createIncome(testDb.db, context, input(family));
    expect(result.occurrences).toBe(3);

    const balances = getBalances(testDb.db, family.familyId, family.currency);
    const net = (name: string) => balances.members.find((m) => m.displayName === name)?.netMinor;
    expect(net("Ada")).toBe(-60000);
    expect(net("Bob")).toBe(30000);
    expect(net("Cara")).toBe(30000);
    expect(balances.sumNetMinor).toBe(0);
  });

  it("shows income occurrences in the unified ledger and dashboard", () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob", "Cara"] });
    const context = contextFor(family.familyId, family.currency, family.members[0]);
    createIncome(testDb.db, context, input(family));

    const income = listExpenses(testDb.db, family.familyId, { kind: "income" });
    expect(income.total).toBe(3);
    expect(income.expenses.every((entry) => entry.kind === "income" && entry.source === "income")).toBe(true);
    expect(listExpenses(testDb.db, family.familyId, { manualOnly: true }).total).toBe(0);

    const dashboard = getDashboard(testDb.db, family.familyId, family.currency);
    expect(dashboard.byKind.find((row) => row.kind === "income")?.amountMinor).toBe(-90000);
    expect(dashboard.trend.familySpendMinor).toEqual([-30000, -30000, -30000]);
    expect(dashboard.check.sumNetMinor).toBe(0);
  });

  it("regenerates future occurrences on edit and keeps occurrences addressable", () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob"] });
    const context = contextFor(family.familyId, family.currency, family.members[0]);
    const { sourceId } = createIncome(
      testDb.db,
      context,
      input(family, {
        startDate: "2030-01-01",
        endDate: "2030-03-01",
        participants: [family.members[0].membershipId, family.members[1].membershipId],
      })
    );
    const result = updateIncome(
      testDb.db,
      context,
      sourceId,
      input(family, {
        startDate: "2030-01-01",
        endDate: "2030-03-01",
        amountMinor: 40000,
        participants: [family.members[0].membershipId, family.members[1].membershipId],
      })
    );
    expect(result.regenerated).toBe(3);
    const listed = listExpenses(testDb.db, family.familyId, { kind: "income" });
    expect(listed.total).toBe(3);
    expect(listed.expenses.every((entry) => entry.amountMinor === 40000)).toBe(true);
  });

  it("cancels future occurrences and marks the source canceled", () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob", "Cara"] });
    const context = contextFor(family.familyId, family.currency, family.members[0]);
    const { sourceId } = createIncome(
      testDb.db,
      context,
      input(family, { startDate: "2030-01-01", endDate: "2030-03-01" })
    );
    cancelIncome(testDb.db, family.familyId, sourceId);
    expect(listExpenses(testDb.db, family.familyId, { kind: "income" }).total).toBe(0);
    const source = listIncomes(testDb.db, family.familyId).find((row) => row.id === sourceId);
    expect(source?.occurrences).toBe(0);
    expect(source?.canceledAt).toBeTruthy();
  });

  it("supports one-time income as a single occurrence", () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob"] });
    const context = contextFor(family.familyId, family.currency, family.members[0]);
    const result = createIncome(
      testDb.db,
      context,
      input(family, { kind: "one_time", startDate: "2026-05-15", endDate: undefined })
    );
    expect(result.occurrences).toBe(1);
    const listed = listExpenses(testDb.db, family.familyId, { kind: "income" });
    expect(listed.total).toBe(1);
    expect(listed.expenses[0].expenseDate).toBe("2026-05-15");
    const source = listIncomes(testDb.db, family.familyId)[0];
    expect(source.kind).toBe("one_time");
    const balances = getBalances(testDb.db, family.familyId, family.currency);
    expect(balances.sumNetMinor).toBe(0);
    expect(balances.members.find((m) => m.displayName === "Ada")?.netMinor).toBe(-15000);
    expect(balances.members.find((m) => m.displayName === "Bob")?.netMinor).toBe(15000);
  });

  it("rejects a receiver that is not an active family member", () => {
    const family = seedFamily(testDb.db);
    const context = contextFor(family.familyId, family.currency, family.members[0]);
    expect(() =>
      createIncome(testDb.db, context, input(family, { receiverMembershipId: "missing" }))
    ).toThrow("PARTICIPANT_NOT_ACTIVE");
  });
});
