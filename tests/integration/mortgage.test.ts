import { beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../setup";
import { contextFor, seedFamily } from "../factory";
import {
  createMortgage,
  deleteMortgage,
  getMortgageForEdit,
  getMortgageSchedule,
  listMortgages,
  updateMortgage,
} from "@/server/services/mortgages";
import { listExpenses } from "@/server/services/expenses";

let testDb: TestDatabase;

beforeEach(() => {
  testDb = createTestDatabase();
});

function input(family: ReturnType<typeof seedFamily>, overrides: Record<string, unknown> = {}) {
  const [ada, bob] = family.members;
  return {
    description: "Home",
    principalMinor: 10_000_000,
    taegBp: 600,
    termMonths: 240,
    firstDueDate: "2030-01-01",
    amortizationPlan: "french",
    contributionBasis: "principal_only",
    payerMembershipId: ada.membershipId,
    participants: [ada.membershipId, bob.membershipId],
    split: { mode: "equal" },
    ...overrides,
  };
}

describe("mortgage", () => {
  it("principal-only shares the principal while recording the full outlay", () => {
    const family = seedFamily(testDb.db);
    const { mortgageId } = createMortgage(
      testDb.db,
      contextFor(family.familyId, family.currency, family.members[0]),
      input(family)
    );

    const summary = listMortgages(testDb.db, family.familyId)[0];
    expect(summary.familySharedMinor).toBe(10_000_000);
    expect(summary.payerOutlayMinor).toBeGreaterThan(10_000_000);

    const plan = getMortgageSchedule(testDb.db, family.familyId, mortgageId);
    expect(plan.installments).toHaveLength(240);
    const principalSum = plan.installments.reduce((sum, row) => sum + row.principalMinor, 0);
    expect(principalSum).toBe(10_000_000);
    expect(plan.totals.familySharedMinor).toBe(10_000_000);
  });

  it("total-cost shares principal plus interest", () => {
    const family = seedFamily(testDb.db);
    createMortgage(
      testDb.db,
      contextFor(family.familyId, family.currency, family.members[0]),
      input(family, { contributionBasis: "total_cost" })
    );
    const summary = listMortgages(testDb.db, family.familyId)[0];
    expect(summary.familySharedMinor).toBeGreaterThan(summary.principalMinor);
    expect(summary.familySharedMinor).toBe(summary.payerOutlayMinor);
  });

  it("Italian plan keeps a constant principal part", () => {
    const family = seedFamily(testDb.db);
    const { mortgageId } = createMortgage(
      testDb.db,
      contextFor(family.familyId, family.currency, family.members[0]),
      input(family, { amortizationPlan: "italian", termMonths: 120, principalMinor: 1_200_000 })
    );
    const plan = getMortgageSchedule(testDb.db, family.familyId, mortgageId);
    expect(plan.installments[0].principalMinor).toBe(10_000);
    expect(plan.installments[119].principalMinor).toBe(10_000);
    expect(plan.installments[0].totalMinor).toBeGreaterThan(plan.installments[119].totalMinor);
  });

  it("zero TAEG makes both bases identical", () => {
    const family = seedFamily(testDb.db);
    createMortgage(
      testDb.db,
      contextFor(family.familyId, family.currency, family.members[0]),
      input(family, { taegBp: 0, contributionBasis: "total_cost" })
    );
    const summary = listMortgages(testDb.db, family.familyId)[0];
    expect(summary.familySharedMinor).toBe(summary.principalMinor);
  });

  it("rejects cross-family schedule access", () => {
    const first = seedFamily(testDb.db);
    const second = seedFamily(testDb.db);
    const { mortgageId } = createMortgage(
      testDb.db,
      contextFor(first.familyId, first.currency, first.members[0]),
      input(first)
    );
    expect(() => getMortgageSchedule(testDb.db, second.familyId, mortgageId)).toThrow("NOT_FOUND");
  });

  it("shares the principal always and only a configurable percentage of interest", () => {
    const family = seedFamily(testDb.db);
    const { mortgageId } = createMortgage(
      testDb.db,
      contextFor(family.familyId, family.currency, family.members[0]),
      input(family, {
        principalMinor: 10_000_000,
        taegBp: 600,
        termMonths: 12,
        interestSharePercent: 50,
      })
    );
    const plan = getMortgageSchedule(testDb.db, family.familyId, mortgageId);
    const sharedInterest = plan.installments.reduce(
      (sum, row) => sum + Math.floor((row.interestMinor * 5_000 + 5_000) / 10_000),
      0
    );
    expect(plan.totals.familySharedMinor).toBe(10_000_000 + sharedInterest);
    expect(plan.totals.familySharedMinor).toBeLessThan(plan.totals.payerOutlayMinor);
    expect(plan.mortgage.interestShareBp).toBe(5_000);
    for (const row of plan.installments) {
      const expected =
        row.principalMinor + Math.floor((row.interestMinor * 5_000 + 5_000) / 10_000);
      expect(row.shares.reduce((sum, share) => sum + share.shareMinor, 0)).toBe(expected);
    }
  });

  it("updates an existing mortgage, recalculating future installments", () => {
    const family = seedFamily(testDb.db);
    const context = contextFor(family.familyId, family.currency, family.members[0]);
    const { mortgageId } = createMortgage(testDb.db, context, input(family, { termMonths: 12 }));
    updateMortgage(
      testDb.db,
      context,
      mortgageId,
      input(family, {
        description: "Renegotiated",
        principalMinor: 12_000_000,
        taegBp: 450,
        termMonths: 120,
        interestSharePercent: 75,
      })
    );
    const plan = getMortgageSchedule(testDb.db, family.familyId, mortgageId);
    expect(plan.mortgage.description).toBe("Renegotiated");
    expect(plan.mortgage.principalMinor).toBe(12_000_000);
    expect(plan.installments).toHaveLength(120);
    expect(plan.mortgage.interestShareBp).toBe(7_500);
    expect(plan.installments.reduce((sum, row) => sum + row.principalMinor, 0)).toBe(12_000_000);
  });

  it("deletes a mortgage and all its installments", () => {
    const family = seedFamily(testDb.db);
    const context = contextFor(family.familyId, family.currency, family.members[0]);
    const { mortgageId } = createMortgage(testDb.db, context, input(family, { termMonths: 12 }));
    expect(listExpenses(testDb.db, family.familyId).total).toBe(12);
    deleteMortgage(testDb.db, family.familyId, mortgageId);
    expect(listMortgages(testDb.db, family.familyId)).toHaveLength(0);
    expect(listExpenses(testDb.db, family.familyId).total).toBe(0);
  });

  it("exposes mortgage data for editing", () => {
    const family = seedFamily(testDb.db);
    const [ada, bob] = family.members;
    const context = contextFor(family.familyId, family.currency, ada);
    const { mortgageId } = createMortgage(testDb.db, context, input(family, { termMonths: 12 }));
    const editable = getMortgageForEdit(testDb.db, family.familyId, mortgageId);
    expect(editable.participants.sort()).toEqual([ada.membershipId, bob.membershipId].sort());
    expect(editable.payerMembershipId).toBe(ada.membershipId);
  });
});
