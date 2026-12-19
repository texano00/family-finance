import { z } from "zod";
import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import {
  eniplenitudeBills,
  eniplenitudeConfigs,
  expenseShares,
  expenses,
  families,
  memberships,
} from "@/server/db/schema";
import { uuidv7 } from "@/server/db/ids";
import { HttpError } from "@/server/http/errors";
import { assertActiveMembership } from "@/server/repositories/scoped";
import { decryptSecret, encryptSecret } from "@/server/crypto";
import {
  EniPlenitudeError,
  EniPlenitudeHttpClient,
  buildBillDescription,
  parseBillAmountMinor,
  parseDdMmYyyyToISO,
  type EniPlenitudeBill,
  type EniPlenitudeClient,
} from "@/server/integrations/enipenitude-client";
import { computeShares } from "./splits";

export const eniplenitudeFrequencySchema = z.enum(["hourly", "daily", "weekly", "monthly"]);

export const eniplenitudeConfigSchema = z.object({
  username: z.string().trim().min(3).max(200),
  password: z.string().max(500).optional(),
  enabled: z.boolean().default(false),
  frequency: eniplenitudeFrequencySchema.default("daily"),
  payerMembershipId: z.string().min(1),
  participants: z.array(z.string().min(1)).min(1),
});

export type EniplenitudeConfigInput = z.infer<typeof eniplenitudeConfigSchema>;

export interface EniplenitudeContext {
  familyId: string;
  membershipId: string;
}

export interface EniplenitudePublicConfig {
  id: string;
  username: string;
  hasPassword: boolean;
  enabled: boolean;
  frequency: "hourly" | "daily" | "weekly" | "monthly";
  payerMembershipId: string;
  participants: string[];
  lastRunAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
  lastImportedCount: number | null;
  updatedAt: string;
}

const FREQUENCY_MS: Record<EniplenitudeConfigInput["frequency"], number> = {
  hourly: 60 * 60 * 1000,
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
  monthly: 30 * 24 * 60 * 60 * 1000,
};

function parseParticipants(json: string): string[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : [];
  } catch {
    return [];
  }
}

function publicConfig(row: typeof eniplenitudeConfigs.$inferSelect): EniplenitudePublicConfig {
  return {
    id: row.id,
    username: row.username,
    hasPassword: Boolean(row.passwordEncrypted),
    enabled: row.enabled === 1,
    frequency: eniplenitudeFrequencySchema.parse(row.frequency),
    payerMembershipId: row.payerMembershipId,
    participants: parseParticipants(row.participantIdsJson),
    lastRunAt: row.lastRunAt,
    lastStatus: row.lastStatus,
    lastError: row.lastError,
    lastImportedCount: row.lastImportedCount,
    updatedAt: row.updatedAt,
  };
}

function rawConfig(db: AppDatabase, familyId: string) {
  return db
    .select()
    .from(eniplenitudeConfigs)
    .where(eq(eniplenitudeConfigs.familyId, familyId))
    .get();
}

export function getEniplenitudeConfig(
  db: AppDatabase,
  familyId: string
): EniplenitudePublicConfig | null {
  const row = rawConfig(db, familyId);
  return row ? publicConfig(row) : null;
}

export function saveEniplenitudeConfig(
  db: AppDatabase,
  context: EniplenitudeContext,
  rawInput: unknown
): EniplenitudePublicConfig {
  const input = eniplenitudeConfigSchema.parse(rawInput);
  assertActiveMembership(db, context.familyId, input.payerMembershipId);
  const participants = Array.from(new Set(input.participants));
  for (const participant of participants) {
    assertActiveMembership(db, context.familyId, participant);
  }

  const existing = rawConfig(db, context.familyId);
  const password = input.password;
  if (!existing && !password) {
    throw new HttpError(422, "ENIPLENITUDE_PASSWORD_REQUIRED");
  }
  const passwordEncrypted =
    password && password.length > 0 ? encryptSecret(password) : existing!.passwordEncrypted;
  const now = new Date().toISOString();

  if (existing) {
    db.update(eniplenitudeConfigs)
      .set({
        username: input.username,
        passwordEncrypted,
        enabled: input.enabled ? 1 : 0,
        frequency: input.frequency,
        payerMembershipId: input.payerMembershipId,
        participantIdsJson: JSON.stringify(participants),
        updatedAt: now,
        updatedByMembershipId: context.membershipId,
      })
      .where(eq(eniplenitudeConfigs.id, existing.id))
      .run();
  } else {
    db.insert(eniplenitudeConfigs)
      .values({
        id: uuidv7(),
        familyId: context.familyId,
        username: input.username,
        passwordEncrypted,
        enabled: input.enabled ? 1 : 0,
        frequency: input.frequency,
        payerMembershipId: input.payerMembershipId,
        participantIdsJson: JSON.stringify(participants),
        lastRunAt: null,
        lastStatus: null,
        lastError: null,
        lastImportedCount: null,
        createdAt: now,
        updatedAt: now,
        updatedByMembershipId: context.membershipId,
      })
      .run();
  }

  return publicConfig(rawConfig(db, context.familyId)!);
}

export interface EniplenitudeSyncResult {
  imported: number;
  skipped: number;
  errors: string[];
}

async function delay(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function syncEniplenitude(
  db: AppDatabase,
  familyId: string,
  options: {
    now?: Date;
    client?: EniPlenitudeClient;
    skipPdf?: boolean;
  } = {}
): Promise<EniplenitudeSyncResult> {
  const config = rawConfig(db, familyId);
  if (!config) throw new HttpError(404, "ENIPLENITUDE_NOT_CONFIGURED");

  const family = db.select({ currency: families.currency }).from(families).where(eq(families.id, familyId)).get();
  if (!family) throw new HttpError(404, "NOT_FOUND");

  const runAt = (options.now ?? new Date()).toISOString();
  let client = options.client;
  try {
    if (!client) {
      const password = decryptSecret(config.passwordEncrypted);
      client = new EniPlenitudeHttpClient(config.username, password);
    }
    await client.login();
    const bills = await client.listBills();

    const activeRows = db
      .select({ id: memberships.id })
      .from(memberships)
      .where(and(eq(memberships.familyId, familyId), eq(memberships.status, "active")))
      .all();
    const activeIds = new Set(activeRows.map((row) => row.id));
    if (activeIds.size === 0) throw new HttpError(422, "NO_PARTICIPANTS");
    const payerMembershipId = activeIds.has(config.payerMembershipId)
      ? config.payerMembershipId
      : activeIds.values().next().value as string;
    let participants = parseParticipants(config.participantIdsJson).filter((id) => activeIds.has(id));
    if (participants.length === 0) participants = [payerMembershipId];

    const existingRows = db
      .select({ billNumber: eniplenitudeBills.billNumber })
      .from(eniplenitudeBills)
      .where(eq(eniplenitudeBills.familyId, familyId))
      .all();
    const existing = new Set(existingRows.map((row) => row.billNumber));

    const result: EniplenitudeSyncResult = { imported: 0, skipped: 0, errors: [] };
    const ordered = [...bills].sort((left, right) => {
      const leftDate = parseDdMmYyyyToISO(left.emissione) ?? "";
      const rightDate = parseDdMmYyyyToISO(right.emissione) ?? "";
      return leftDate.localeCompare(rightDate);
    });

    for (const bill of ordered) {
      await importBill(db, {
        bill,
        familyId,
        currency: family.currency,
        payerMembershipId,
        participants,
        membershipId: config.updatedByMembershipId,
        client,
        skipPdf: options.skipPdf ?? false,
        now: runAt,
        existing,
        result,
      });
      if (!options.skipPdf && result.imported > 0) await delay(250);
    }

    db.update(eniplenitudeConfigs)
      .set({
        lastRunAt: runAt,
        lastStatus: result.errors.length > 0 ? "partial" : "success",
        lastError: result.errors.length > 0 ? result.errors.join("\n").slice(0, 2000) : null,
        lastImportedCount: result.imported,
        updatedAt: runAt,
      })
      .where(eq(eniplenitudeConfigs.id, config.id))
      .run();

    return result;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : typeof error === "string" ? error : "Unknown error";
    db.update(eniplenitudeConfigs)
      .set({
        lastRunAt: runAt,
        lastStatus: "error",
        lastError: message.slice(0, 2000),
        lastImportedCount: 0,
        updatedAt: runAt,
      })
      .where(eq(eniplenitudeConfigs.id, config.id))
      .run();
    if (error instanceof HttpError) throw error;
    if (error instanceof EniPlenitudeError) throw new HttpError(502, "ENIPLENITUDE_SYNC_FAILED");
    throw new HttpError(502, "ENIPLENITUDE_SYNC_FAILED");
  }
}

async function importBill(
  db: AppDatabase,
  input: {
    bill: EniPlenitudeBill;
    familyId: string;
    currency: string;
    payerMembershipId: string;
    participants: string[];
    membershipId: string | null;
    client: EniPlenitudeClient;
    skipPdf: boolean;
    now: string;
    existing: Set<string>;
    result: EniplenitudeSyncResult;
  }
): Promise<void> {
  const billNumber = String(input.bill.numeroBolletta ?? "").trim();
  if (!billNumber || input.existing.has(billNumber)) {
    input.result.skipped += 1;
    return;
  }
  const amountMinor = parseBillAmountMinor(input.bill.importo);
  if (amountMinor <= 0) {
    input.result.skipped += 1;
    return;
  }

  const issueDate = parseDdMmYyyyToISO(input.bill.emissione);
  const dueDate = parseDdMmYyyyToISO(input.bill.scadenza);
  const expenseDate = issueDate ?? dueDate ?? input.now.slice(0, 10);
  const description = buildBillDescription(input.bill);
  const shares = computeShares(amountMinor, input.participants, { mode: "equal" });

  let pdfBytes: Buffer | null = null;
  let pdfFilename: string | null = null;
  if (!input.skipPdf) {
    try {
      const pdf = await input.client.downloadPdf(billNumber);
      pdfBytes = pdf.bytes;
      pdfFilename = pdf.filename ?? `fattura-${billNumber}.pdf`;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      input.result.errors.push(`PDF ${billNumber}: ${message}`);
    }
  }

  const expenseId = uuidv7();
  const billId = uuidv7();
  db.transaction((tx) => {
    tx.insert(expenses)
      .values({
        id: expenseId,
        familyId: input.familyId,
        kind: "one_time",
        source: "enipenitude",
        description,
        amountMinor,
        currency: input.currency,
        expenseDate,
        payerMembershipId: input.payerMembershipId,
        recurringGroupId: null,
        mortgageId: null,
        installmentIndex: null,
        principalPartMinor: null,
        interestPartMinor: null,
        payerOutlayMinor: amountMinor,
        createdByMembershipId: input.membershipId,
        createdAt: input.now,
        updatedAt: input.now,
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
    tx.insert(eniplenitudeBills)
      .values({
        id: billId,
        familyId: input.familyId,
        billNumber,
        invoiceId: input.bill.idFattura !== undefined ? String(input.bill.idFattura) : null,
        issueDate,
        dueDate,
        billingPeriod: input.bill.periodoCompetenzaFatture ?? null,
        description,
        amountMinor,
        currency: input.currency,
        expenseId,
        pdfFilename,
        pdfBytes,
        createdAt: input.now,
      })
      .run();
  });
  input.existing.add(billNumber);
  input.result.imported += 1;
}

export function getEniplenitudeBillForExpense(
  db: AppDatabase,
  familyId: string,
  expenseId: string
):
  | {
      billNumber: string;
      pdfBytes: Buffer | null;
      pdfFilename: string | null;
      description: string;
    }
  | null {
  const row = db
    .select({
      billNumber: eniplenitudeBills.billNumber,
      pdfBytes: eniplenitudeBills.pdfBytes,
      pdfFilename: eniplenitudeBills.pdfFilename,
      description: eniplenitudeBills.description,
    })
    .from(eniplenitudeBills)
    .where(and(eq(eniplenitudeBills.familyId, familyId), eq(eniplenitudeBills.expenseId, expenseId)))
    .get();
  return row ? { ...row, pdfBytes: row.pdfBytes ?? null } : null;
}

export function isEniplenitudeDue(
  lastRunAt: string | null,
  frequency: EniplenitudeConfigInput["frequency"],
  now = new Date()
): boolean {
  if (!lastRunAt) return true;
  const last = new Date(lastRunAt).getTime();
  if (Number.isNaN(last)) return true;
  return now.getTime() - last >= FREQUENCY_MS[frequency];
}

let syncRunning = false;

export async function runDueEniplenitudeSyncs(
  db: AppDatabase,
  now = new Date()
): Promise<{ checked: number; synced: number }> {
  if (syncRunning) return { checked: 0, synced: 0 };
  syncRunning = true;
  try {
    const configs = db.select().from(eniplenitudeConfigs).where(eq(eniplenitudeConfigs.enabled, 1)).all();
    let synced = 0;
    for (const config of configs) {
      if (!isEniplenitudeDue(config.lastRunAt, eniplenitudeFrequencySchema.parse(config.frequency), now)) {
        continue;
      }
      try {
        await syncEniplenitude(db, config.familyId, { now });
        synced += 1;
      } catch (error) {
        console.error(`EniPlenitude sync failed for family ${config.familyId}`, error);
      }
    }
    return { checked: configs.length, synced };
  } finally {
    syncRunning = false;
  }
}
