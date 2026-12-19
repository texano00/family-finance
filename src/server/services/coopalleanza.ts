import { z } from "zod";
import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import {
  coopalleanzaConfigs,
  coopalleanzaReceipts,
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
  CoopError,
  CoopSessionExpiredError,
  CoopAlleanzaHttpClient,
  buildCoopReceiptDescription,
  normalizeCoopSessionInput,
  parseCoopReceiptAmountMinor,
  parseCoopReceiptDate,
  parseCoopReceiptStore,
  type CoopAlleanzaClient,
  type CoopReceipt,
} from "@/server/integrations/coopalleanza-client";
import { computeShares } from "./splits";

export const coopalleanzaFrequencySchema = z.enum(["hourly", "daily", "weekly", "monthly"]);

export const coopalleanzaConfigSchema = z.object({
  username: z.string().trim().min(3).max(200),
  password: z.string().max(500).optional(),
  session: z.string().max(50_000).optional(),
  enabled: z.boolean().default(false),
  frequency: coopalleanzaFrequencySchema.default("daily"),
  payerMembershipId: z.string().min(1),
  participants: z.array(z.string().min(1)).min(1),
});

export type CoopalleanzaConfigInput = z.infer<typeof coopalleanzaConfigSchema>;

export interface CoopalleanzaContext {
  familyId: string;
  membershipId: string;
}

export interface CoopalleanzaPublicConfig {
  id: string;
  username: string;
  hasPassword: boolean;
  hasSession: boolean;
  sessionUpdatedAt: string | null;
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

const FREQUENCY_MS: Record<CoopalleanzaConfigInput["frequency"], number> = {
  hourly: 60 * 60 * 1000,
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
  monthly: 30 * 24 * 60 * 60 * 1000,
};

function parseParticipants(json: string): string[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string")
      : [];
  } catch {
    return [];
  }
}

function publicConfig(row: typeof coopalleanzaConfigs.$inferSelect): CoopalleanzaPublicConfig {
  return {
    id: row.id,
    username: row.username,
    hasPassword: Boolean(row.passwordEncrypted),
    hasSession: Boolean(row.sessionEncrypted),
    sessionUpdatedAt: row.sessionUpdatedAt,
    enabled: row.enabled === 1,
    frequency: coopalleanzaFrequencySchema.parse(row.frequency),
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
    .from(coopalleanzaConfigs)
    .where(eq(coopalleanzaConfigs.familyId, familyId))
    .get();
}

export function getCoopalleanzaConfig(
  db: AppDatabase,
  familyId: string
): CoopalleanzaPublicConfig | null {
  const row = rawConfig(db, familyId);
  return row ? publicConfig(row) : null;
}

export function saveCoopalleanzaConfig(
  db: AppDatabase,
  context: CoopalleanzaContext,
  rawInput: unknown
): CoopalleanzaPublicConfig {
  const input = coopalleanzaConfigSchema.parse(rawInput);
  assertActiveMembership(db, context.familyId, input.payerMembershipId);
  const participants = Array.from(new Set(input.participants));
  for (const participant of participants) {
    assertActiveMembership(db, context.familyId, participant);
  }

  const existing = rawConfig(db, context.familyId);
  const password = input.password;
  if (!existing && !password) throw new HttpError(422, "COOP_PASSWORD_REQUIRED");
  const passwordEncrypted =
    password && password.length > 0 ? encryptSecret(password) : existing!.passwordEncrypted;

  let sessionEncrypted = existing?.sessionEncrypted ?? null;
  let sessionUpdatedAt = existing?.sessionUpdatedAt ?? null;
  if (input.session && input.session.trim().length > 0) {
    try {
      sessionEncrypted = encryptSecret(normalizeCoopSessionInput(input.session));
    } catch (error) {
      if (error instanceof CoopError) throw new HttpError(422, "COOP_SESSION_INVALID");
      throw error;
    }
    sessionUpdatedAt = new Date().toISOString();
  }

  const now = new Date().toISOString();
  if (existing) {
    db.update(coopalleanzaConfigs)
      .set({
        username: input.username,
        passwordEncrypted,
        sessionEncrypted,
        sessionUpdatedAt,
        enabled: input.enabled ? 1 : 0,
        frequency: input.frequency,
        payerMembershipId: input.payerMembershipId,
        participantIdsJson: JSON.stringify(participants),
        updatedAt: now,
        updatedByMembershipId: context.membershipId,
      })
      .where(eq(coopalleanzaConfigs.id, existing.id))
      .run();
  } else {
    db.insert(coopalleanzaConfigs)
      .values({
        id: uuidv7(),
        familyId: context.familyId,
        username: input.username,
        passwordEncrypted,
        sessionEncrypted,
        sessionUpdatedAt,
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

export interface CoopalleanzaSyncResult {
  imported: number;
  skipped: number;
  errors: string[];
}

function patchRunState(
  db: AppDatabase,
  configId: string,
  values: {
    lastRunAt: string;
    lastStatus: string;
    lastError: string | null;
    lastImportedCount: number;
  }
) {
  db.update(coopalleanzaConfigs)
    .set({ ...values, updatedAt: values.lastRunAt })
    .where(eq(coopalleanzaConfigs.id, configId))
    .run();
}

async function delay(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function syncCoopalleanza(
  db: AppDatabase,
  familyId: string,
  options: {
    now?: Date;
    client?: CoopAlleanzaClient;
    skipPdf?: boolean;
  } = {}
): Promise<CoopalleanzaSyncResult> {
  const config = rawConfig(db, familyId);
  if (!config) throw new HttpError(404, "COOP_NOT_CONFIGURED");

  const family = db
    .select({ currency: families.currency })
    .from(families)
    .where(eq(families.id, familyId))
    .get();
  if (!family) throw new HttpError(404, "NOT_FOUND");

  const runAt = (options.now ?? new Date()).toISOString();
  if (!config.sessionEncrypted) {
    patchRunState(db, config.id, {
      lastRunAt: runAt,
      lastStatus: "error",
      lastError: "COOP_SESSION_REQUIRED",
      lastImportedCount: 0,
    });
    throw new HttpError(422, "COOP_SESSION_REQUIRED");
  }

  let client = options.client;
  try {
    if (!client) {
      client = new CoopAlleanzaHttpClient(decryptSecret(config.sessionEncrypted));
    }
    const receipts = await client.listReceipts();

    const activeRows = db
      .select({ id: memberships.id })
      .from(memberships)
      .where(and(eq(memberships.familyId, familyId), eq(memberships.status, "active")))
      .all();
    const activeIds = new Set(activeRows.map((row) => row.id));
    if (activeIds.size === 0) throw new HttpError(422, "NO_PARTICIPANTS");
    const payerMembershipId = activeIds.has(config.payerMembershipId)
      ? config.payerMembershipId
      : (activeIds.values().next().value as string);
    let participants = parseParticipants(config.participantIdsJson).filter((id) =>
      activeIds.has(id)
    );
    if (participants.length === 0) participants = [payerMembershipId];

    const existingRows = db
      .select({
        receiptId: coopalleanzaReceipts.receiptId,
        transactionId: coopalleanzaReceipts.transactionId,
      })
      .from(coopalleanzaReceipts)
      .where(eq(coopalleanzaReceipts.familyId, familyId))
      .all();
    const existing = new Set(existingRows.map((row) => `${row.receiptId}|${row.transactionId}`));

    const result: CoopalleanzaSyncResult = { imported: 0, skipped: 0, errors: [] };
    const ordered = [...receipts].sort((left, right) => {
      const leftDate = parseCoopReceiptDate(left.receiptDateRaw) ?? "";
      const rightDate = parseCoopReceiptDate(right.receiptDateRaw) ?? "";
      return leftDate.localeCompare(rightDate);
    });

    let sessionExpired = false;
    for (const receipt of ordered) {
      if (sessionExpired) break;
      const done = await importReceipt(db, {
        receipt,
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
        onSessionExpired: () => {
          sessionExpired = true;
        },
      });
      if (done && !options.skipPdf) await delay(150);
    }

    if (sessionExpired) {
      const message = result.errors.join("\n") || "COOP_SESSION_EXPIRED";
      patchRunState(db, config.id, {
        lastRunAt: runAt,
        lastStatus: "error",
        lastError: message.slice(0, 2000),
        lastImportedCount: result.imported,
      });
      throw new HttpError(401, "COOP_SESSION_EXPIRED");
    }

    patchRunState(db, config.id, {
      lastRunAt: runAt,
      lastStatus: result.errors.length > 0 ? "partial" : "success",
      lastError: result.errors.length > 0 ? result.errors.join("\n").slice(0, 2000) : null,
      lastImportedCount: result.imported,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError && error.code === "COOP_SESSION_EXPIRED") throw error;
    const message =
      error instanceof Error ? error.message : typeof error === "string" ? error : "Unknown error";
    patchRunState(db, config.id, {
      lastRunAt: runAt,
      lastStatus: "error",
      lastError: message.slice(0, 2000),
      lastImportedCount: 0,
    });
    if (error instanceof HttpError) throw error;
    if (error instanceof CoopSessionExpiredError) throw new HttpError(401, "COOP_SESSION_EXPIRED");
    if (error instanceof CoopError) throw new HttpError(502, "COOP_SYNC_FAILED");
    throw new HttpError(502, "COOP_SYNC_FAILED");
  }
}

async function importReceipt(
  db: AppDatabase,
  input: {
    receipt: CoopReceipt;
    familyId: string;
    currency: string;
    payerMembershipId: string;
    participants: string[];
    membershipId: string | null;
    client: CoopAlleanzaClient;
    skipPdf: boolean;
    now: string;
    existing: Set<string>;
    result: CoopalleanzaSyncResult;
    onSessionExpired: () => void;
  }
): Promise<boolean> {
  const receiptId = input.receipt.id?.trim();
  const transactionId = input.receipt.transactionId?.trim();
  if (!receiptId || !transactionId) {
    input.result.skipped += 1;
    return false;
  }
  const key = `${receiptId}|${transactionId}`;
  if (input.existing.has(key)) {
    input.result.skipped += 1;
    return false;
  }
  const amountMinor = parseCoopReceiptAmountMinor(input.receipt.raw);
  if (amountMinor <= 0) {
    input.result.skipped += 1;
    return false;
  }

  const receiptDate = parseCoopReceiptDate(input.receipt.receiptDateRaw);
  const storeName = parseCoopReceiptStore(input.receipt.raw);
  const description = buildCoopReceiptDescription(storeName, receiptDate);
  const expenseDate = receiptDate ?? input.now.slice(0, 10);
  const shares = computeShares(amountMinor, input.participants, { mode: "equal" });

  let pdfBytes: Buffer | null = null;
  let pdfFilename: string | null = null;
  if (!input.skipPdf) {
    try {
      const pdf = await input.client.downloadPdf(receiptId, transactionId);
      pdfBytes = pdf.bytes;
      pdfFilename = pdf.filename ?? `scontrino-${receiptId}.pdf`;
    } catch (error) {
      if (error instanceof CoopSessionExpiredError) {
        input.result.errors.push(`Session expired while downloading ${receiptId}`);
        input.onSessionExpired();
        return false;
      }
      const message = error instanceof Error ? error.message : String(error);
      input.result.errors.push(`PDF ${receiptId}: ${message}`);
    }
  }

  const expenseId = uuidv7();
  const rowId = uuidv7();
  db.transaction((tx) => {
    tx.insert(expenses)
      .values({
        id: expenseId,
        familyId: input.familyId,
        kind: "one_time",
        source: "coopalleanza",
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
    tx.insert(coopalleanzaReceipts)
      .values({
        id: rowId,
        familyId: input.familyId,
        receiptId,
        transactionId,
        userId: input.receipt.userId,
        receiptDatetime: input.receipt.receiptDateRaw,
        receiptDate,
        storeName,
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
  input.existing.add(key);
  input.result.imported += 1;
  return true;
}

export function getCoopalleanzaReceiptForExpense(
  db: AppDatabase,
  familyId: string,
  expenseId: string
):
  | {
      receiptId: string;
      pdfBytes: Buffer | null;
      pdfFilename: string | null;
      description: string;
    }
  | null {
  const row = db
    .select({
      receiptId: coopalleanzaReceipts.receiptId,
      pdfBytes: coopalleanzaReceipts.pdfBytes,
      pdfFilename: coopalleanzaReceipts.pdfFilename,
      description: coopalleanzaReceipts.description,
    })
    .from(coopalleanzaReceipts)
    .where(
      and(eq(coopalleanzaReceipts.familyId, familyId), eq(coopalleanzaReceipts.expenseId, expenseId))
    )
    .get();
  return row ? { ...row, pdfBytes: row.pdfBytes ?? null } : null;
}

export function isCoopalleanzaDue(
  lastRunAt: string | null,
  frequency: CoopalleanzaConfigInput["frequency"],
  now = new Date()
): boolean {
  if (!lastRunAt) return true;
  const last = new Date(lastRunAt).getTime();
  if (Number.isNaN(last)) return true;
  return now.getTime() - last >= FREQUENCY_MS[frequency];
}

let coopSyncRunning = false;

export async function runDueCoopalleanzaSyncs(
  db: AppDatabase,
  now = new Date()
): Promise<{ checked: number; synced: number }> {
  if (coopSyncRunning) return { checked: 0, synced: 0 };
  coopSyncRunning = true;
  try {
    const configs = db
      .select()
      .from(coopalleanzaConfigs)
      .where(eq(coopalleanzaConfigs.enabled, 1))
      .all();
    let synced = 0;
    for (const config of configs) {
      if (
        !isCoopalleanzaDue(
          config.lastRunAt,
          coopalleanzaFrequencySchema.parse(config.frequency),
          now
        )
      ) {
        continue;
      }
      try {
        await syncCoopalleanza(db, config.familyId, { now });
        synced += 1;
      } catch (error) {
        console.error(`CoopAlleanza sync failed for family ${config.familyId}`, error);
      }
    }
    return { checked: configs.length, synced };
  } finally {
    coopSyncRunning = false;
  }
}
