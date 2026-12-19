import { z } from "zod";
import { and, eq, gte } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { incomeOccurrences, incomeShares, incomeSources } from "@/server/db/schema";
import { uuidv7 } from "@/server/db/ids";
import { HttpError } from "@/server/http/errors";
import { todayISO } from "@/lib/dates";
import { assertActiveMembership } from "@/server/repositories/scoped";
import { generateOccurrences } from "./recurrence";
import { computeShares, splitSchema, type ComputedShare, type SplitInput } from "./splits";

export const incomeInputSchema = z.object({
  kind: z.enum(["recurring", "one_time"]).default("recurring"),
  description: z.string().trim().min(1).max(200),
  amountMinor: z.number().int().positive(),
  receiverMembershipId: z.string().min(1),
  participants: z.array(z.string().min(1)).min(1),
  split: splitSchema.default({ mode: "equal" }),
  frequency: z.enum(["weekly", "monthly", "yearly"]).default("monthly"),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export type IncomeInput = z.infer<typeof incomeInputSchema>;

export interface IncomeContext {
  familyId: string;
  currency: string;
  membershipId: string;
}

type Tx = Parameters<Parameters<AppDatabase["transaction"]>[0]>[0];

function validate(db: AppDatabase, context: IncomeContext, input: IncomeInput) {
  assertActiveMembership(db, context.familyId, input.receiverMembershipId);
  for (const participant of input.participants) {
    assertActiveMembership(db, context.familyId, participant);
  }
}

function splitColumns(split: SplitInput) {
  return {
    splitMode: split.mode,
    splitValuesJson: split.mode === "equal" ? null : JSON.stringify(split.values ?? {}),
  };
}

function resolveDates(input: IncomeInput): { dates: string[]; endDate: string } {
  if (input.kind === "one_time") {
    return { dates: [input.startDate], endDate: input.startDate };
  }
  if (!input.endDate) throw new HttpError(422, "END_BEFORE_START");
  return {
    dates: generateOccurrences(input.frequency, input.startDate, input.endDate),
    endDate: input.endDate,
  };
}

function insertOccurrences(
  tx: Tx,
  context: IncomeContext,
  sourceId: string,
  description: string,
  amountMinor: number,
  receiverMembershipId: string,
  dates: string[],
  shares: ComputedShare[],
  now: string
) {
  for (const date of dates) {
    const occurrenceId = uuidv7();
    tx.insert(incomeOccurrences)
      .values({
        id: occurrenceId,
        familyId: context.familyId,
        sourceId,
        description,
        occurrenceDate: date,
        amountMinor,
        currency: context.currency,
        receiverMembershipId,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    for (const share of shares) {
      tx.insert(incomeShares)
        .values({
          id: uuidv7(),
          occurrenceId,
          membershipId: share.membershipId,
          shareMinor: share.shareMinor,
        })
        .run();
    }
  }
}

export function createIncome(
  db: AppDatabase,
  context: IncomeContext,
  rawInput: unknown
): { sourceId: string; occurrences: number } {
  const input = incomeInputSchema.parse(rawInput);
  validate(db, context, input);
  const { dates, endDate } = resolveDates(input);
  const shares = computeShares(input.amountMinor, input.participants, input.split);
  const sourceId = uuidv7();
  const now = new Date().toISOString();
  const split = splitColumns(input.split);

  db.transaction((tx) => {
    tx.insert(incomeSources)
      .values({
        id: sourceId,
        familyId: context.familyId,
        kind: input.kind,
        description: input.description,
        amountMinor: input.amountMinor,
        currency: context.currency,
        receiverMembershipId: input.receiverMembershipId,
        splitMode: split.splitMode,
        splitValuesJson: split.splitValuesJson,
        frequency: input.frequency,
        startDate: input.startDate,
        endDate,
        createdByMembershipId: context.membershipId,
        createdAt: now,
        updatedAt: now,
        canceledAt: null,
      })
      .run();

    insertOccurrences(
      tx,
      context,
      sourceId,
      input.description,
      input.amountMinor,
      input.receiverMembershipId,
      dates,
      shares,
      now
    );
  });

  return { sourceId, occurrences: dates.length };
}

export function updateIncome(
  db: AppDatabase,
  context: IncomeContext,
  sourceId: string,
  rawInput: unknown
): { regenerated: number } {
  const input = incomeInputSchema.parse(rawInput);
  const source = db
    .select()
    .from(incomeSources)
    .where(and(eq(incomeSources.id, sourceId), eq(incomeSources.familyId, context.familyId)))
    .get();
  if (!source) throw new HttpError(404, "NOT_FOUND");
  if (source.canceledAt) throw new HttpError(409, "CANCELED");

  validate(db, context, input);
  const today = todayISO();
  const { dates, endDate } = resolveDates(input);
  if (input.kind === "recurring" && endDate < today) throw new HttpError(409, "PAST_ONLY_CHANGE");

  const futureDates = input.kind === "one_time" ? dates : dates.filter((date) => date >= today);
  const shares = computeShares(input.amountMinor, input.participants, input.split);
  const split = splitColumns(input.split);
  const now = new Date().toISOString();

  db.transaction((tx) => {
    if (input.kind === "one_time") {
      tx.delete(incomeOccurrences).where(eq(incomeOccurrences.sourceId, sourceId)).run();
    } else {
      tx.delete(incomeOccurrences)
        .where(and(eq(incomeOccurrences.sourceId, sourceId), gte(incomeOccurrences.occurrenceDate, today)))
        .run();
    }
    tx.update(incomeSources)
      .set({
        kind: input.kind,
        description: input.description,
        amountMinor: input.amountMinor,
        receiverMembershipId: input.receiverMembershipId,
        splitMode: split.splitMode,
        splitValuesJson: split.splitValuesJson,
        frequency: input.frequency,
        startDate: input.startDate,
        endDate,
        updatedAt: now,
      })
      .where(eq(incomeSources.id, sourceId))
      .run();
    insertOccurrences(
      tx,
      context,
      sourceId,
      input.description,
      input.amountMinor,
      input.receiverMembershipId,
      futureDates,
      shares,
      now
    );
  });

  return { regenerated: futureDates.length };
}

export function cancelIncome(db: AppDatabase, familyId: string, sourceId: string): void {
  const source = db
    .select()
    .from(incomeSources)
    .where(and(eq(incomeSources.id, sourceId), eq(incomeSources.familyId, familyId)))
    .get();
  if (!source) throw new HttpError(404, "NOT_FOUND");
  const today = todayISO();
  const now = new Date().toISOString();
  db.transaction((tx) => {
    tx.delete(incomeOccurrences)
      .where(and(eq(incomeOccurrences.sourceId, sourceId), gte(incomeOccurrences.occurrenceDate, today)))
      .run();
    tx.update(incomeSources)
      .set({ canceledAt: now, updatedAt: now })
      .where(eq(incomeSources.id, sourceId))
      .run();
  });
}

export function listIncomes(db: AppDatabase, familyId: string) {
  const sources = db
    .select()
    .from(incomeSources)
    .where(eq(incomeSources.familyId, familyId))
    .all();
  return sources.map((source) => {
    const occurrences = db
      .select({ id: incomeOccurrences.id })
      .from(incomeOccurrences)
      .where(eq(incomeOccurrences.sourceId, source.id))
      .all().length;
    return { ...source, occurrences };
  });
}

export function getIncome(db: AppDatabase, familyId: string, sourceId: string) {
  const source = db
    .select()
    .from(incomeSources)
    .where(and(eq(incomeSources.id, sourceId), eq(incomeSources.familyId, familyId)))
    .get();
  if (!source) throw new HttpError(404, "NOT_FOUND");
  return source;
}
