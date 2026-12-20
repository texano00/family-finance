import { z } from "zod";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import {
  expenseShares,
  expenses,
  incomeOccurrences,
  incomeShares,
  memberships,
  users,
} from "@/server/db/schema";
import { uuidv7 } from "@/server/db/ids";
import { HttpError } from "@/server/http/errors";
import { assertActiveMembership, assertOwnedFamily } from "@/server/repositories/scoped";
import { splitSchema, computeShares } from "./splits";

export const expenseInputSchema = z.object({
  description: z.string().trim().min(1).max(200),
  amountMinor: z.number().int().positive(),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  payerMembershipId: z.string().min(1),
  participants: z.array(z.string().min(1)).min(1),
  split: splitSchema.default({ mode: "equal" }),
});

export type ExpenseInput = z.infer<typeof expenseInputSchema>;

export interface ExpenseContext {
  familyId: string;
  currency: string;
  membershipId: string;
}

function validateParticipants(db: AppDatabase, context: ExpenseContext, input: ExpenseInput) {
  assertActiveMembership(db, context.familyId, input.payerMembershipId);
  for (const participant of input.participants) {
    assertActiveMembership(db, context.familyId, participant);
  }
}

export function createExpense(
  db: AppDatabase,
  context: ExpenseContext,
  rawInput: unknown
): string {
  const input = expenseInputSchema.parse(rawInput);
  validateParticipants(db, context, input);
  const shares = computeShares(input.amountMinor, input.participants, input.split);

  const expenseId = uuidv7();
  const now = new Date().toISOString();

  db.transaction((tx) => {
    tx.insert(expenses)
      .values({
        id: expenseId,
        familyId: context.familyId,
        kind: "one_time",
        source: "manual",
        description: input.description,
        amountMinor: input.amountMinor,
        currency: context.currency,
        expenseDate: input.expenseDate,
        payerMembershipId: input.payerMembershipId,
        recurringGroupId: null,
        mortgageId: null,
        installmentIndex: null,
        principalPartMinor: null,
        interestPartMinor: null,
        payerOutlayMinor: input.amountMinor,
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
  });

  return expenseId;
}

export function updateExpense(
  db: AppDatabase,
  context: ExpenseContext,
  expenseId: string,
  rawInput: unknown
): void {
  const input = expenseInputSchema.parse(rawInput);
  const current = db
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.familyId, context.familyId)))
    .get();
  if (!current) throw new HttpError(404, "NOT_FOUND");
  if (current.kind !== "one_time" || current.source !== "manual") {
    throw new HttpError(409, "KIND_NOT_EDITABLE");
  }

  validateParticipants(db, context, input);
  const shares = computeShares(input.amountMinor, input.participants, input.split);

  db.transaction((tx) => {
    tx.update(expenses)
      .set({
        description: input.description,
        amountMinor: input.amountMinor,
        expenseDate: input.expenseDate,
        payerMembershipId: input.payerMembershipId,
        payerOutlayMinor: input.amountMinor,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(expenses.id, expenseId))
      .run();
    tx.delete(expenseShares).where(eq(expenseShares.expenseId, expenseId)).run();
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
  });
}

export function deleteExpense(db: AppDatabase, familyId: string, expenseId: string): void {
  const current = db
    .select({
      id: expenses.id,
      familyId: expenses.familyId,
      kind: expenses.kind,
      source: expenses.source,
    })
    .from(expenses)
    .where(eq(expenses.id, expenseId))
    .get();
  if (!current) throw new HttpError(404, "NOT_FOUND");
  assertOwnedFamily(familyId, current.familyId);
  if (current.kind !== "one_time" || current.source !== "manual") {
    throw new HttpError(409, "KIND_NOT_EDITABLE");
  }
  db.delete(expenses).where(eq(expenses.id, expenseId)).run();
}

export const EXPENSE_SORTS = [
  "date",
  "description",
  "kind",
  "payer",
  "amount",
  "shares",
] as const;

export function isExpenseSort(value: string | undefined): value is ExpenseSort {
  return (
    typeof value === "string" &&
    (EXPENSE_SORTS as readonly string[]).includes(value)
  );
}

export type ExpenseSort = (typeof EXPENSE_SORTS)[number];

export interface ExpenseWithShares {
  id: string;
  kind: string;
  source: string;
  description: string;
  amountMinor: number;
  currency: string;
  expenseDate: string;
  payerMembershipId: string;
  payerName: string;
  payerEmail: string;
  recurringGroupId: string | null;
  mortgageId: string | null;
  installmentIndex: number | null;
  principalPartMinor: number | null;
  interestPartMinor: number | null;
  payerOutlayMinor: number | null;
  createdAt: string;
  shares: { membershipId: string; displayName: string; shareMinor: number }[];
}

export interface ExpenseFilters {
  from?: string;
  to?: string;
  kind?: string;
  manualOnly?: boolean;
  memberId?: string;
  sort?: string;
  dir?: string;
  page?: number;
  size?: number;
}

export function listExpenses(
  db: AppDatabase,
  familyId: string,
  filters: ExpenseFilters = {}
): { expenses: ExpenseWithShares[]; total: number } {
  const page = Math.max(1, filters.page ?? 1);
  const size = Math.min(200, Math.max(1, filters.size ?? 50));
  const includeExpenses = !filters.kind || filters.kind !== "income";
  const includeIncome =
    !filters.manualOnly && (!filters.kind || filters.kind === "income");

  const expenseEntries: ExpenseWithShares[] = [];
  if (includeExpenses) {
    const conditions = [eq(expenses.familyId, familyId)];
    if (filters.from) conditions.push(gte(expenses.expenseDate, filters.from));
    if (filters.to) conditions.push(lte(expenses.expenseDate, filters.to));
    if (filters.kind) conditions.push(eq(expenses.kind, filters.kind));
    if (filters.manualOnly) {
      conditions.push(eq(expenses.kind, "one_time"), eq(expenses.source, "manual"));
    }
    if (filters.memberId) {
      conditions.push(
        sql`(${expenses.payerMembershipId} = ${filters.memberId} OR EXISTS (
          SELECT 1 FROM expense_shares es
          WHERE es.expense_id = ${expenses.id} AND es.membership_id = ${filters.memberId}
        ))`
      );
    }

    const rows = db
      .select({
        id: expenses.id,
        kind: expenses.kind,
        source: expenses.source,
        description: expenses.description,
        amountMinor: expenses.amountMinor,
        currency: expenses.currency,
        expenseDate: expenses.expenseDate,
        payerMembershipId: expenses.payerMembershipId,
        payerName: users.displayName,
        payerEmail: users.email,
        recurringGroupId: expenses.recurringGroupId,
        mortgageId: expenses.mortgageId,
        installmentIndex: expenses.installmentIndex,
        principalPartMinor: expenses.principalPartMinor,
        interestPartMinor: expenses.interestPartMinor,
        payerOutlayMinor: expenses.payerOutlayMinor,
        createdAt: expenses.createdAt,
      })
      .from(expenses)
      .innerJoin(memberships, eq(memberships.id, expenses.payerMembershipId))
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(...conditions))
      .all();

    for (const row of rows) {
      expenseEntries.push({ ...row, shares: [] });
    }
  }

  const incomeEntries: ExpenseWithShares[] = [];
  if (includeIncome) {
    const conditions = [eq(incomeOccurrences.familyId, familyId)];
    if (filters.from) conditions.push(gte(incomeOccurrences.occurrenceDate, filters.from));
    if (filters.to) conditions.push(lte(incomeOccurrences.occurrenceDate, filters.to));
    if (filters.memberId) {
      conditions.push(
        sql`(${incomeOccurrences.receiverMembershipId} = ${filters.memberId} OR EXISTS (
          SELECT 1 FROM income_shares ins
          WHERE ins.occurrence_id = ${incomeOccurrences.id} AND ins.membership_id = ${filters.memberId}
        ))`
      );
    }

    const rows = db
      .select({
        id: incomeOccurrences.id,
        description: incomeOccurrences.description,
        amountMinor: incomeOccurrences.amountMinor,
        currency: incomeOccurrences.currency,
        expenseDate: incomeOccurrences.occurrenceDate,
        payerMembershipId: incomeOccurrences.receiverMembershipId,
        payerName: users.displayName,
        payerEmail: users.email,
        createdAt: incomeOccurrences.createdAt,
      })
      .from(incomeOccurrences)
      .innerJoin(memberships, eq(memberships.id, incomeOccurrences.receiverMembershipId))
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(...conditions))
      .all();

    for (const row of rows) {
      incomeEntries.push({
        id: row.id,
        kind: "income",
        source: "income",
        description: row.description,
        amountMinor: row.amountMinor,
        currency: row.currency,
        expenseDate: row.expenseDate,
        payerMembershipId: row.payerMembershipId,
        payerName: row.payerName,
        payerEmail: row.payerEmail,
        recurringGroupId: null,
        mortgageId: null,
        installmentIndex: null,
        principalPartMinor: null,
        interestPartMinor: null,
        payerOutlayMinor: null,
        createdAt: row.createdAt,
        shares: [],
      });
    }
  }

  const sortKey: ExpenseSort = isExpenseSort(filters.sort) ? filters.sort : "date";
  const direction = filters.dir === "asc" ? 1 : filters.dir === "desc" ? -1 : sortKey === "date" ? -1 : 1;
  const combinedRaw = [...expenseEntries, ...incomeEntries];
  const shareCounts = new Map<string, number>();
  if (sortKey === "shares") {
    const expenseIds = combinedRaw.filter((row) => row.kind !== "income").map((row) => row.id);
    const incomeIds = combinedRaw.filter((row) => row.kind === "income").map((row) => row.id);
    if (expenseIds.length > 0) {
      const rows = db
        .select({ id: expenseShares.expenseId })
        .from(expenseShares)
        .where(inArray(expenseShares.expenseId, expenseIds))
        .all();
      for (const row of rows) {
        shareCounts.set(row.id, (shareCounts.get(row.id) ?? 0) + 1);
      }
    }
    if (incomeIds.length > 0) {
      const rows = db
        .select({ id: incomeShares.occurrenceId })
        .from(incomeShares)
        .where(inArray(incomeShares.occurrenceId, incomeIds))
        .all();
      for (const row of rows) {
        shareCounts.set(row.id, (shareCounts.get(row.id) ?? 0) + 1);
      }
    }
  }
  const combined = combinedRaw.sort((left, right) => {
    let difference = 0;
    switch (sortKey) {
      case "date":
        difference = left.expenseDate.localeCompare(right.expenseDate);
        break;
      case "description":
        difference = left.description.localeCompare(right.description, undefined, {
          sensitivity: "base",
        });
        break;
      case "kind":
        difference = left.kind.localeCompare(right.kind);
        break;
      case "payer":
        difference = left.payerName.localeCompare(right.payerName, undefined, {
          sensitivity: "base",
        });
        break;
      case "amount":
        difference = left.amountMinor - right.amountMinor;
        break;
      case "shares":
        difference = (shareCounts.get(left.id) ?? 0) - (shareCounts.get(right.id) ?? 0);
        break;
    }
    if (difference !== 0) return difference * direction;
    if (left.expenseDate !== right.expenseDate) return left.expenseDate < right.expenseDate ? 1 : -1;
    if (left.createdAt !== right.createdAt) return left.createdAt < right.createdAt ? 1 : -1;
    return left.id < right.id ? 1 : -1;
  });
  const total = combined.length;
  const pageRows = combined.slice((page - 1) * size, page * size);
  const expenseIds = pageRows.filter((row) => row.kind !== "income").map((row) => row.id);
  const incomeIds = pageRows.filter((row) => row.kind === "income").map((row) => row.id);

  const shareRows =
    expenseIds.length > 0
      ? db
          .select({
            expenseId: expenseShares.expenseId,
            membershipId: expenseShares.membershipId,
            displayName: users.displayName,
            shareMinor: expenseShares.shareMinor,
          })
          .from(expenseShares)
          .innerJoin(memberships, eq(memberships.id, expenseShares.membershipId))
          .innerJoin(users, eq(users.id, memberships.userId))
          .where(inArray(expenseShares.expenseId, expenseIds))
          .all()
      : [];

  const incomeShareRows =
    incomeIds.length > 0
      ? db
          .select({
            occurrenceId: incomeShares.occurrenceId,
            membershipId: incomeShares.membershipId,
            displayName: users.displayName,
            shareMinor: incomeShares.shareMinor,
          })
          .from(incomeShares)
          .innerJoin(memberships, eq(memberships.id, incomeShares.membershipId))
          .innerJoin(users, eq(users.id, memberships.userId))
          .where(inArray(incomeShares.occurrenceId, incomeIds))
          .all()
      : [];

  return {
    expenses: pageRows.map((row) => ({
      ...row,
      shares:
        row.kind === "income"
          ? incomeShareRows
              .filter((share) => share.occurrenceId === row.id)
              .map((share) => ({
                membershipId: share.membershipId,
                displayName: share.displayName,
                shareMinor: share.shareMinor,
              }))
          : shareRows
              .filter((share) => share.expenseId === row.id)
              .map((share) => ({
                membershipId: share.membershipId,
                displayName: share.displayName,
                shareMinor: share.shareMinor,
              })),
    })),
    total,
  };
}

export function getExpense(
  db: AppDatabase,
  familyId: string,
  expenseId: string
): ExpenseWithShares {
  const direct = db
    .select({ id: expenses.id })
    .from(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.familyId, familyId)))
    .get();
  if (!direct) throw new HttpError(404, "NOT_FOUND");

  const rows = db
    .select({
      id: expenses.id,
      kind: expenses.kind,
      source: expenses.source,
      description: expenses.description,
      amountMinor: expenses.amountMinor,
      currency: expenses.currency,
      expenseDate: expenses.expenseDate,
      payerMembershipId: expenses.payerMembershipId,
      payerName: users.displayName,
      payerEmail: users.email,
      recurringGroupId: expenses.recurringGroupId,
      mortgageId: expenses.mortgageId,
      installmentIndex: expenses.installmentIndex,
      principalPartMinor: expenses.principalPartMinor,
      interestPartMinor: expenses.interestPartMinor,
      payerOutlayMinor: expenses.payerOutlayMinor,
      createdAt: expenses.createdAt,
    })
    .from(expenses)
    .innerJoin(memberships, eq(memberships.id, expenses.payerMembershipId))
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(expenses.id, expenseId))
    .all();
  const row = rows[0];

  const shares = db
    .select({
      membershipId: expenseShares.membershipId,
      displayName: users.displayName,
      shareMinor: expenseShares.shareMinor,
    })
    .from(expenseShares)
    .innerJoin(memberships, eq(memberships.id, expenseShares.membershipId))
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(expenseShares.expenseId, expenseId))
    .all();

  return { ...row, shares };
}
