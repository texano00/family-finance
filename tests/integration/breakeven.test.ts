import { beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../setup";
import { contextFor, seedFamily } from "../factory";
import { createExpense } from "@/server/services/expenses";
import { createMortgage } from "@/server/services/mortgages";
import { getBalances } from "@/server/services/balances";
import { getDashboard } from "@/server/services/dashboard";
import { addMonthsClipped, todayISO } from "@/lib/dates";

let testDb: TestDatabase;

beforeEach(() => {
  testDb = createTestDatabase();
});

describe("mortgage as-of-today and breakeven projection", () => {
  it("counts only paid mortgage installments and projects when creditors/debtors break even", () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob"] });
    const [ada, bob] = family.members;
    const today = todayISO();
    const [year, month] = today.split("-").map(Number);
    const thisMonthFirst = `${year}-${String(month).padStart(2, "0")}-01`;
    const cashDate = addMonthsClipped(thisMonthFirst, -2);
    const firstDueDate = addMonthsClipped(thisMonthFirst, -1);

    // Bob pays cash; Ada will repay through monthly mortgage installments.
    createExpense(testDb.db, contextFor(family.familyId, family.currency, bob), {
      description: "Cash down payment",
      amountMinor: 400_000,
      expenseDate: cashDate,
      payerMembershipId: bob.membershipId,
      participants: [ada.membershipId, bob.membershipId],
      split: { mode: "equal" },
    });
    createMortgage(testDb.db, contextFor(family.familyId, family.currency, ada), {
      description: "Home",
      principalMinor: 600_000,
      taegBp: 0,
      termMonths: 6,
      firstDueDate,
      amortizationPlan: "french",
      contributionBasis: "principal_only",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
      split: { mode: "equal" },
    });

    const balances = getBalances(testDb.db, family.familyId, family.currency);
    const net = (name: string) => balances.members.find((m) => m.displayName === name)?.netMinor;
    // Two installments are already paid (previous month and current month); four remain future.
    expect(net("Ada")).toBe(-100_000);
    expect(net("Bob")).toBe(100_000);
    expect(balances.sumNetMinor).toBe(0);

    const dashboard = getDashboard(testDb.db, family.familyId, family.currency);
    const expectedBreakevenMonth = addMonthsClipped(thisMonthFirst, 2).slice(0, 7);
    for (const item of dashboard.breakeven.items) {
      expect(item.breakevenMonth).toBe(expectedBreakevenMonth);
      expect(item.monthsToBreakeven).toBe(2);
    }
    expect(dashboard.breakeven.firstBreakevenMonth).toBe(expectedBreakevenMonth);
  });
});
