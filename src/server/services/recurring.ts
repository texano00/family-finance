import { z } from "zod";
import { and, eq, gte } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { expenseShares, expenses, recurringGroups } from "@/server/db/schema";
import { uuidv7 } from "@/server/db/ids";
import { HttpError } from "@/server/http/errors";
import { todayISO } from "@/lib/dates";
import { assertActiveMembership, assertOwnedFamily } from "@/server/repositories/scoped";
import { computeShares, splitSchema } from "./splits";
import { generateOccurrences } from "./recurrence";

export const recurringInputSchema = z.object({
  description: z.string().trim().min(1).max(200),
  amountMinor: z.number().int().positive(),
  payerMembershipId: z.string().min(1),
  participants: z.array(z.string().min(1)).min(1),
  split: splitSchema.default({ mode: "equal" }),
  frequency: z.enum(["weekly", "monthly", "yearly"]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export type RecurringInput = z.infer<typeof recurringInputSchema>;

export interface RecurringContext {
  familyId: string;
  currency: string;
  membershipId: string;
}

function validate(db: AppDatabase, context: RecurringContext, input: RecurringInput) {
  assertActiveMembership(db, context.familyId, input.payerMembershipId);
  for (const participant of input.participants) {
    assertActiveMembership(db, context.familyId, participant);
  }
}

export function createRecurring(
  db: AppDatabase,
  context: RecurringContext,
  rawInput: unknown
): { groupId: string; occurrences: number } {
  const input = recurringInputSchema.parse(rawInput);
  validate(db, context, input);
  const dates = generateOccurrences(input.frequency, input.startDate, input.endDate);
  const shares = computeShares(input.amountMinor, input.participants, input.split);

  const groupId = uuidv7();
  const now = new Date().toISOString();

  db.transaction((tx) => {
    tx.insert(recurringGroups)
      .values({
        id: groupId,
        familyId: context.familyId,
        description: input.description,
        amountMinor: input.amountMinor,
        currency: context.currency,
        payerMembershipId: input.payerMembershipId,
        frequency: input.frequency,
        startDate: input.startDate,
        endDate: input.endDate,
        createdByMembershipId: context.membershipId,
        createdAt: now,
        updatedAt: now,
        canceledAt: null,
      })
      .run();

    for (const date of dates) {
      const expenseId = uuidv7();
      tx.insert(expenses)
        .values({
          id: expenseId,
          familyId: context.familyId,
          kind: "recurring",
          description: input.description,
          amountMinor: input.amountMinor,
          currency: context.currency,
          expenseDate: date,
          payerMembershipId: input.payerMembershipId,
          recurringGroupId: groupId,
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
    }
  });

  return { groupId, occurrences: dates.length };
}

export function updateRecurring(
  db: AppDatabase,
  context: RecurringContext,
  groupId: string,
  rawInput: unknown
): { regenerated: number } {
  const input = recurringInputSchema.parse(rawInput);
  const group = db
    .select()
    .from(recurringGroups)
    .where(and(eq(recurringGroups.id, groupId), eq(recurringGroups.familyId, context.familyId)))
    .get();
  if (!group) throw new HttpError(404, "NOT_FOUND");
  if (group.canceledAt) throw new HttpError(409, "CANCELED");

  validate(db, context, input);
  const today = todayISO();
  if (input.endDate < today) throw new HttpError(409, "PAST_ONLY_CHANGE");

  const allDates = generateOccurrences(input.frequency, input.startDate, input.endDate);
  const futureDates = allDates.filter((date) => date >= today);
  const shares = computeShares(input.amountMinor, input.participants, input.split);
  const now = new Date().toISOString();

  db.transaction((tx) => {
    tx.delete(expenses)
      .where(and(eq(expenses.recurringGroupId, groupId), gte(expenses.expenseDate, today)))
      .run();

    tx.update(recurringGroups)
      .set({
        description: input.description,
        amountMinor: input.amountMinor,
        payerMembershipId: input.payerMembershipId,
        frequency: input.frequency,
        startDate: input.startDate,
        endDate: input.endDate,
        updatedAt: now,
      })
      .where(eq(recurringGroups.id, groupId))
      .run();

    for (const date of futureDates) {
      const expenseId = uuidv7();
      tx.insert(expenses)
        .values({
          id: expenseId,
          familyId: context.familyId,
          kind: "recurring",
          description: input.description,
          amountMinor: input.amountMinor,
          currency: context.currency,
          expenseDate: date,
          payerMembershipId: input.payerMembershipId,
          recurringGroupId: groupId,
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
    }
  });

  return { regenerated: futureDates.length };
}

export function cancelRecurring(
  db: AppDatabase,
  familyId: string,
  groupId: string
): void {
  const group = db
    .select()
    .from(recurringGroups)
    .where(and(eq(recurringGroups.id, groupId), eq(recurringGroups.familyId, familyId)))
    .get();
  if (!group) throw new HttpError(404, "NOT_FOUND");
  const today = todayISO();
  db.transaction((tx) => {
    tx.delete(expenses)
      .where(and(eq(expenses.recurringGroupId, groupId), gte(expenses.expenseDate, today)))
      .run();
    tx.update(recurringGroups)
      .set({ canceledAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
      .where(eq(recurringGroups.id, groupId))
      .run();
  });
}

export function listRecurring(db: AppDatabase, familyId: string) {
  const groups = db
    .select()
    .from(recurringGroups)
    .where(eq(recurringGroups.familyId, familyId))
    .all();
  return groups.map((group) => {
    const count = db
      .select({ id: expenses.id })
      .from(expenses)
      .where(eq(expenses.recurringGroupId, group.id))
      .all().length;
    return { ...group, occurrences: count };
  });
}

export function getRecurring(db: AppDatabase, familyId: string, groupId: string) {
  const group = db
    .select()
    .from(recurringGroups)
    .where(and(eq(recurringGroups.id, groupId), eq(recurringGroups.familyId, familyId)))
    .get();
  if (!group) throw new HttpError(404, "NOT_FOUND");
  return group;
}

export { assertOwnedFamily };
