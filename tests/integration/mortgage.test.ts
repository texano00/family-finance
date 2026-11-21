import { beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../setup";
import { contextFor, seedFamily } from "../factory";
import {
  createMortgage,
  getMortgageSchedule,
  listMortgages,
} from "@/server/services/mortgages";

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
});
