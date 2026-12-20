import { beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../setup";
import { contextFor, seedFamily } from "../factory";
import { createExpense } from "@/server/services/expenses";
import { createIncome } from "@/server/services/income";
import { getDashboard } from "@/server/services/dashboard";

let testDb: TestDatabase;

beforeEach(() => {
  testDb = createTestDatabase();
});

function setup() {
  const family = seedFamily(testDb.db, { members: ["Ada", "Bob"] });
  const [ada, bob] = family.members;
  const context = contextFor(family.familyId, family.currency, ada);
  createExpense(testDb.db, context, {
    description: "January",
    amountMinor: 1000,
    expenseDate: "2026-01-10",
    payerMembershipId: ada.membershipId,
    participants: [ada.membershipId, bob.membershipId],
    split: { mode: "equal" },
  });
  createExpense(testDb.db, context, {
    description: "February",
    amountMinor: 3000,
    expenseDate: "2026-02-10",
    payerMembershipId: ada.membershipId,
    participants: [ada.membershipId, bob.membershipId],
    split: { mode: "equal" },
  });
  return { family, ada, bob };
}

describe("dashboard", () => {
  it("returns per-member aggregates that match the ledger and sum to zero", () => {
    const { family } = setup();
    const dashboard = getDashboard(testDb.db, family.familyId, family.currency);
    expect(dashboard.members).toHaveLength(2);
    expect(dashboard.check.sumNetMinor).toBe(0);
    const total = dashboard.members.reduce((sum, member) => sum + member.paidMinor, 0);
    expect(total).toBe(4000);
  });

  it("applies date filters consistently", () => {
    const { family } = setup();
    const january = getDashboard(testDb.db, family.familyId, family.currency, {
      from: "2026-01-01",
      to: "2026-01-31",
    });
    expect(january.members.reduce((sum, member) => sum + member.paidMinor, 0)).toBe(1000);
    expect(january.check.sumNetMinor).toBe(0);
  });

  it("groups totals by expense kind", () => {
    const { family } = setup();
    const dashboard = getDashboard(testDb.db, family.familyId, family.currency);
    const oneTime = dashboard.byKind.find((row) => row.kind === "one_time");
    expect(oneTime?.amountMinor).toBe(4000);
  });

  it("exposes monthly expense and income series for comparison", () => {
    const { family, ada, bob } = setup();
    createIncome(testDb.db, contextFor(family.familyId, family.currency, ada), {
      kind: "one_time",
      description: "Bonus",
      amountMinor: 1000,
      receiverMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
      split: { mode: "equal" },
      frequency: "monthly",
      startDate: "2026-02-15",
    });
    const dashboard = getDashboard(testDb.db, family.familyId, family.currency);
    expect(dashboard.trend.familyExpenseMinor).toEqual([1000, 3000]);
    expect(dashboard.trend.familyIncomeMinor).toEqual([0, 1000]);
    expect(dashboard.trend.familySpendMinor).toEqual([1000, 2000]);
  });

  it("exposes monthly family and per-member trends with cumulative balances", () => {
    const { family, ada, bob } = setup();
    const dashboard = getDashboard(testDb.db, family.familyId, family.currency);
    expect(dashboard.trend.months).toEqual(["2026-01", "2026-02"]);
    expect(dashboard.trend.familySpendMinor).toEqual([1000, 3000]);

    const adaTrend = dashboard.trend.members.find((m) => m.membershipId === ada.membershipId);
    const bobTrend = dashboard.trend.members.find((m) => m.membershipId === bob.membershipId);
    expect(adaTrend?.paidMinor).toEqual([1000, 3000]);
    expect(adaTrend?.shareMinor).toEqual([500, 1500]);
    expect(adaTrend?.cumulativeNetMinor).toEqual([500, 2000]);
    expect(bobTrend?.cumulativeNetMinor).toEqual([-500, -2000]);
  });
});
