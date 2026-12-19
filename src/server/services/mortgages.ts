import { z } from "zod";
import { and, eq, gte, lt, asc, sql } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { expenseShares, expenses, mortgages } from "@/server/db/schema";
import { uuidv7 } from "@/server/db/ids";
import { HttpError } from "@/server/http/errors";
import { addMonthsClipped, todayISO } from "@/lib/dates";
import { assertActiveMembership } from "@/server/repositories/scoped";
import { buildSchedule, summarizeSchedule, type InstallmentRow } from "./amortization";
import { computeShares, splitSchema } from "./splits";

export const mortgageInputSchema = z.object({
  description: z.string().trim().min(1).max(200).default("Mortgage"),
  principalMinor: z.number().int().positive(),
  taegBp: z.number().int().min(0).max(10_000),
  termMonths: z.number().int().min(1).max(600),
  firstDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amortizationPlan: z.enum(["french", "italian"]),
  contributionBasis: z.enum(["principal_only", "total_cost"]).optional(),
  interestSharePercent: z.number().min(0).max(100).optional(),
  payerMembershipId: z.string().min(1),
  participants: z.array(z.string().min(1)).min(1),
  split: splitSchema.default({ mode: "equal" }),
});

export type MortgageInput = z.infer<typeof mortgageInputSchema>;

export interface MortgageContext {
  familyId: string;
  currency: string;
  membershipId: string;
}

/** Converts the configured interest sharing into basis points (0 = principal only, 10000 = total cost). */
function resolveInterestShareBp(input: MortgageInput): number {
  if (input.interestSharePercent !== undefined) {
    return Math.round(input.interestSharePercent * 100);
  }
  return input.contributionBasis === "total_cost" ? 10_000 : 0;
}

function contributionBasisFor(interestShareBp: number): "principal_only" | "total_cost" {
  return interestShareBp === 0 ? "principal_only" : "total_cost";
}

function sharedInterestMinor(interestMinor: number, interestShareBp: number): number {
  if (interestShareBp <= 0 || interestMinor <= 0) return 0;
  if (interestShareBp >= 10_000) return interestMinor;
  return Math.min(interestMinor, Math.floor((interestMinor * interestShareBp + 5_000) / 10_000));
}

function sharedAmount(row: InstallmentRow, interestShareBp: number): number {
  return row.principalMinor + sharedInterestMinor(row.interestMinor, interestShareBp);
}

function insertInstallments(
  tx: Parameters<Parameters<AppDatabase["transaction"]>[0]>[0],
  context: MortgageContext,
  mortgageId: string,
  rows: InstallmentRow[],
  interestShareBp: number,
  input: MortgageInput,
  indexOffset = 0,
  now = new Date().toISOString()
) {
  for (const row of rows) {
    const shared = sharedAmount(row, interestShareBp);
    if (shared <= 0) continue;
    const shares = computeShares(shared, input.participants, input.split);
    const expenseId = uuidv7();
    tx.insert(expenses)
      .values({
        id: expenseId,
        familyId: context.familyId,
        kind: "mortgage_installment",
        description: `${input.description} #${indexOffset + row.index}`,
        amountMinor: shared,
        currency: context.currency,
        expenseDate: row.dueDate,
        payerMembershipId: input.payerMembershipId,
        recurringGroupId: null,
        mortgageId,
        installmentIndex: indexOffset + row.index,
        principalPartMinor: row.principalMinor,
        interestPartMinor: row.interestMinor,
        payerOutlayMinor: row.totalMinor,
        createdByMembershipId: context.membershipId,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    for (const share of shares) {
      tx.insert(expenseShares)
        .values({
          id: uuidv7(),
          expenseId,
          membershipId: share.membershipId,
          shareMinor: share.shareMinor,
        })
        .run();
    }
  }
}

export function createMortgage(
  db: AppDatabase,
  context: MortgageContext,
  rawInput: unknown
): { mortgageId: string; interestMinor: number; totalMinor: number; installments: number } {
  const input = mortgageInputSchema.parse(rawInput);
  assertActiveMembership(db, context.familyId, input.payerMembershipId);
  for (const participant of input.participants) {
    assertActiveMembership(db, context.familyId, participant);
  }

  const rows = buildSchedule({
    principalMinor: input.principalMinor,
    taegBp: input.taegBp,
    termMonths: input.termMonths,
    firstDueDate: input.firstDueDate,
    plan: input.amortizationPlan,
  });
  const summary = summarizeSchedule(rows);
  const interestShareBp = resolveInterestShareBp(input);
  const now = new Date().toISOString();
  const mortgageId = uuidv7();

  db.transaction((tx) => {
    tx.insert(mortgages)
      .values({
        id: mortgageId,
        familyId: context.familyId,
        description: input.description,
        principalMinor: input.principalMinor,
        taegBp: input.taegBp,
        termMonths: input.termMonths,
        firstDueDate: input.firstDueDate,
        amortizationPlan: input.amortizationPlan,
        contributionBasis: contributionBasisFor(interestShareBp),
        interestShareBp,
        payerMembershipId: input.payerMembershipId,
        computedInterestMinor: summary.interestMinor,
        computedTotalMinor: summary.totalMinor,
        createdAt: now,
        updatedAt: now,
        canceledAt: null,
      })
      .run();

    insertInstallments(tx, context, mortgageId, rows, interestShareBp, input, 0, now);
  });

  return {
    mortgageId,
    interestMinor: summary.interestMinor,
    totalMinor: summary.totalMinor,
    installments: rows.length,
  };
}

export interface MortgageSummaryRow {
  mortgageId: string;
  description: string;
  principalMinor: number;
  taegBp: number;
  termMonths: number;
  amortizationPlan: string;
  contributionBasis: string;
  interestShareBp: number;
  payerMembershipId: string;
  firstDueDate: string;
  computedInterestMinor: number;
  computedTotalMinor: number;
  remainingPrincipalMinor: number;
  familySharedMinor: number;
  payerOutlayMinor: number;
  canceledAt: string | null;
}

export function listMortgages(db: AppDatabase, familyId: string): MortgageSummaryRow[] {
  const rows = db
    .select()
    .from(mortgages)
    .where(eq(mortgages.familyId, familyId))
    .all();
  return rows.map((row) => {
    const totals = db.all(sqlAggregates(familyId, row.id)) as unknown as {
      shared: number;
      outlay: number;
      principal: number;
    }[];
    const aggregate = totals[0] ?? { shared: 0, outlay: 0, principal: 0, dueCount: 0 };
    return {
      mortgageId: row.id,
      description: row.description,
      principalMinor: row.principalMinor,
      taegBp: row.taegBp,
      termMonths: row.termMonths,
      amortizationPlan: row.amortizationPlan,
      contributionBasis: row.contributionBasis,
      interestShareBp: row.interestShareBp,
      payerMembershipId: row.payerMembershipId,
      firstDueDate: row.firstDueDate,
      computedInterestMinor: row.computedInterestMinor,
      computedTotalMinor: row.computedTotalMinor,
      remainingPrincipalMinor: row.principalMinor - Number(aggregate.principal ?? 0),
      familySharedMinor: Number(aggregate.shared ?? 0),
      payerOutlayMinor: Number(aggregate.outlay ?? 0),
      canceledAt: row.canceledAt,
    };
  });
}

export function getMortgageForEdit(
  db: AppDatabase,
  familyId: string,
  mortgageId: string
): MortgageSummaryRow & { participants: string[] } {
  const summary = listMortgages(db, familyId).find((row) => row.mortgageId === mortgageId);
  if (!summary) throw new HttpError(404, "NOT_FOUND");
  const participants = db.all(sql`
    SELECT DISTINCT s.membership_id AS membershipId
    FROM expense_shares s
    JOIN expenses e ON e.id = s.expense_id
    WHERE e.family_id = ${familyId} AND e.mortgage_id = ${mortgageId}
  `) as unknown as { membershipId: string }[];
  return { ...summary, participants: participants.map((row) => row.membershipId) };
}

function sqlAggregates(familyId: string, mortgageId: string) {
  return sql`
    SELECT COALESCE(SUM(e.amount_minor), 0) AS shared,
           COALESCE(SUM(e.payer_outlay_minor), 0) AS outlay,
           COALESCE(SUM(e.principal_part_minor), 0) AS principal
    FROM expenses e
    WHERE e.family_id = ${familyId} AND e.mortgage_id = ${mortgageId}
  `;
}

export function getMortgageSchedule(
  db: AppDatabase,
  familyId: string,
  mortgageId: string
): {
  mortgage: MortgageSummaryRow;
  installments: (Omit<InstallmentRow, "totalMinor"> & {
    totalMinor: number;
    payerOutlayMinor: number;
    shares: { membershipId: string; displayName: string; shareMinor: number }[];
  })[];
  totals: { principalMinor: number; interestMinor: number; familySharedMinor: number; payerOutlayMinor: number };
} {
  const summary = listMortgages(db, familyId).find((row) => row.mortgageId === mortgageId);
  if (!summary) throw new HttpError(404, "NOT_FOUND");

  const rows = db
    .select({
      id: expenses.id,
      index: expenses.installmentIndex,
      dueDate: expenses.expenseDate,
      principalMinor: expenses.principalPartMinor,
      interestMinor: expenses.interestPartMinor,
      payerOutlayMinor: expenses.payerOutlayMinor,
      amountMinor: expenses.amountMinor,
    })
    .from(expenses)
    .where(and(eq(expenses.mortgageId, mortgageId), eq(expenses.familyId, familyId)))
    .orderBy(asc(expenses.installmentIndex))
    .all();

  const shares = db.all(sql`
    SELECT s.expense_id AS expenseId, s.membership_id AS membershipId,
           u.display_name AS displayName, s.share_minor AS shareMinor
    FROM expense_shares s
    JOIN expenses e ON e.id = s.expense_id
    JOIN memberships m ON m.id = s.membership_id
    JOIN users u ON u.id = m.user_id
    WHERE e.family_id = ${familyId} AND e.mortgage_id = ${mortgageId}
  `) as unknown as {
    expenseId: string;
    membershipId: string;
    displayName: string;
    shareMinor: number;
  }[];

  return {
    mortgage: summary,
    installments: rows.map((row) => ({
      index: row.index ?? 0,
      dueDate: row.dueDate,
      principalMinor: row.principalMinor ?? 0,
      interestMinor: row.interestMinor ?? 0,
      totalMinor: (row.principalMinor ?? 0) + (row.interestMinor ?? 0),
      payerOutlayMinor: row.payerOutlayMinor ?? 0,
      shares: shares
        .filter((share) => share.expenseId === row.id)
        .map(({ membershipId, displayName, shareMinor }) => ({
          membershipId,
          displayName,
          shareMinor: Number(shareMinor),
        })),
    })),
    totals: {
      principalMinor: summary.principalMinor,
      interestMinor: summary.computedInterestMinor,
      familySharedMinor: summary.familySharedMinor,
      payerOutlayMinor: summary.payerOutlayMinor,
    },
  };
}

export function updateMortgage(
  db: AppDatabase,
  context: MortgageContext,
  mortgageId: string,
  rawInput: unknown
): void {
  const input = mortgageInputSchema.parse(rawInput);
  const row = db
    .select()
    .from(mortgages)
    .where(and(eq(mortgages.id, mortgageId), eq(mortgages.familyId, context.familyId)))
    .get();
  if (!row) throw new HttpError(404, "NOT_FOUND");
  if (row.canceledAt) throw new HttpError(409, "CANCELED");
  assertActiveMembership(db, context.familyId, input.payerMembershipId);
  for (const participant of input.participants) {
    assertActiveMembership(db, context.familyId, participant);
  }

  const today = todayISO();
  const past = db
    .select({
      principalMinor: expenses.principalPartMinor,
      interestMinor: expenses.interestPartMinor,
      index: expenses.installmentIndex,
    })
    .from(expenses)
    .where(
      and(
        eq(expenses.mortgageId, mortgageId),
        eq(expenses.familyId, context.familyId),
        lt(expenses.expenseDate, today)
      )
    )
    .all();

  const pastCount = past.length;
  const pastPrincipal = past.reduce((sum, item) => sum + (item.principalMinor ?? 0), 0);
  const pastInterest = past.reduce((sum, item) => sum + (item.interestMinor ?? 0), 0);
  const remainingPrincipal = input.principalMinor - pastPrincipal;
  const remainingTerm = input.termMonths - pastCount;
  if (remainingPrincipal < 0) throw new HttpError(422, "PRINCIPAL_BELOW_REPAID");
  if (remainingTerm < 0) throw new HttpError(422, "TERM_BELOW_ELAPSED");
  if (remainingTerm === 0 && remainingPrincipal > 0) {
    throw new HttpError(422, "NO_FUTURE_INSTALLMENTS");
  }
  const interestShareBp = resolveInterestShareBp(input);
  const now = new Date().toISOString();

  db.transaction((tx) => {
    tx.delete(expenses)
      .where(and(eq(expenses.mortgageId, mortgageId), gte(expenses.expenseDate, today)))
      .run();

    let futureInterest = 0;
    if (remainingTerm > 0 && remainingPrincipal > 0) {
      const rows = buildSchedule({
        principalMinor: remainingPrincipal,
        taegBp: input.taegBp,
        termMonths: remainingTerm,
        firstDueDate: addMonthsClipped(input.firstDueDate, pastCount),
        plan: input.amortizationPlan,
      });
      futureInterest = summarizeSchedule(rows).interestMinor;
      insertInstallments(tx, context, mortgageId, rows, interestShareBp, input, pastCount, now);
    }

    const interestTotal = pastInterest + futureInterest;
    tx.update(mortgages)
      .set({
        description: input.description,
        principalMinor: input.principalMinor,
        taegBp: input.taegBp,
        termMonths: input.termMonths,
        firstDueDate: input.firstDueDate,
        amortizationPlan: input.amortizationPlan,
        contributionBasis: contributionBasisFor(interestShareBp),
        interestShareBp,
        payerMembershipId: input.payerMembershipId,
        computedInterestMinor: interestTotal,
        computedTotalMinor: input.principalMinor + interestTotal,
        updatedAt: now,
      })
      .where(eq(mortgages.id, mortgageId))
      .run();
  });
}

export function deleteMortgage(db: AppDatabase, familyId: string, mortgageId: string): void {
  const row = db
    .select({ id: mortgages.id })
    .from(mortgages)
    .where(and(eq(mortgages.id, mortgageId), eq(mortgages.familyId, familyId)))
    .get();
  if (!row) throw new HttpError(404, "NOT_FOUND");
  db.delete(mortgages).where(eq(mortgages.id, mortgageId)).run();
}

export function cancelMortgage(
  db: AppDatabase,
  familyId: string,
  mortgageId: string
): void {
  const row = db
    .select()
    .from(mortgages)
    .where(and(eq(mortgages.id, mortgageId), eq(mortgages.familyId, familyId)))
    .get();
  if (!row) throw new HttpError(404, "NOT_FOUND");
  const today = todayISO();
  db.transaction((tx) => {
    tx.delete(expenses)
      .where(and(eq(expenses.mortgageId, mortgageId), gte(expenses.expenseDate, today)))
      .run();
    tx.update(mortgages)
      .set({ canceledAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
      .where(eq(mortgages.id, mortgageId))
      .run();
  });
}
