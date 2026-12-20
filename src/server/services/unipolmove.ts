import { z } from "zod";
import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import {
  expenseShares,
  expenses,
  families,
  memberships,
  unipolmoveConfigs,
  unipolmoveInvoices,
} from "@/server/db/schema";
import { uuidv7 } from "@/server/db/ids";
import { HttpError } from "@/server/http/errors";
import { assertActiveMembership } from "@/server/repositories/scoped";
import { decryptSecret, encryptSecret } from "@/server/crypto";
import {
  UnipolmoveAuthError,
  UnipolmoveError,
  UnipolmoveHttpClient,
  buildUnipolmoveInvoiceDescription,
  normalizeUnipolmoveDate,
  parseUnipolmoveAmountMinor,
  resolveUnipolmoveExpenseDate,
  type UnipolmoveClient,
  type UnipolmoveInvoice,
} from "@/server/integrations/unipolmove-client";
import { computeShares } from "./splits";

export const unipolmoveFrequencySchema = z.enum(["hourly", "daily", "weekly", "monthly"]);

export const unipolmoveConfigSchema = z.object({
  username: z.string().trim().max(200).optional(),
  password: z.string().max(500).optional(),
  enabled: z.boolean().default(false),
  frequency: unipolmoveFrequencySchema.default("daily"),
  payerMembershipId: z.string().min(1),
  participants: z.array(z.string().min(1)).min(1),
});

export type UnipolmoveConfigInput = z.infer<typeof unipolmoveConfigSchema>;

export interface UnipolmoveContext {
  familyId: string;
  membershipId: string;
}

export interface UnipolmovePublicConfig {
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

const FREQUENCY_MS: Record<UnipolmoveConfigInput["frequency"], number> = {
  hourly: 60 * 60 * 1000,
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
  monthly: 30 * 24 * 60 * 60 * 1000,
};

function envCredentials(): { username: string; password: string } {
  return {
    username: (process.env.UNIPOLMOVE_USERNAME ?? "").trim(),
    password: process.env.UNIPOLMOVE_PASSWORD ?? "",
  };
}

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

function publicConfig(row: typeof unipolmoveConfigs.$inferSelect): UnipolmovePublicConfig {
  return {
    id: row.id,
    username: row.username,
    hasPassword: Boolean(row.passwordEncrypted),
    enabled: row.enabled === 1,
    frequency: unipolmoveFrequencySchema.parse(row.frequency),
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
    .from(unipolmoveConfigs)
    .where(eq(unipolmoveConfigs.familyId, familyId))
    .get();
}

export function getUnipolmoveConfig(
  db: AppDatabase,
  familyId: string
): UnipolmovePublicConfig | null {
  const row = rawConfig(db, familyId);
  return row ? publicConfig(row) : null;
}

export function saveUnipolmoveConfig(
  db: AppDatabase,
  context: UnipolmoveContext,
  rawInput: unknown
): UnipolmovePublicConfig {
  const input = unipolmoveConfigSchema.parse(rawInput);
  assertActiveMembership(db, context.familyId, input.payerMembershipId);
  const participants = Array.from(new Set(input.participants));
  for (const participant of participants) {
    assertActiveMembership(db, context.familyId, participant);
  }

  const existing = rawConfig(db, context.familyId);
  const env = envCredentials();
  const username = input.username || existing?.username || env.username;
  if (!username) throw new HttpError(422, "UNIPOLMOVE_USERNAME_REQUIRED");

  const password = input.password;
  let passwordEncrypted: string;
  if (password && password.length > 0) {
    passwordEncrypted = encryptSecret(password);
  } else if (existing) {
    passwordEncrypted = existing.passwordEncrypted;
  } else if (env.password) {
    passwordEncrypted = encryptSecret(env.password);
  } else {
    throw new HttpError(422, "UNIPOLMOVE_PASSWORD_REQUIRED");
  }

  const now = new Date().toISOString();
  if (existing) {
    db.update(unipolmoveConfigs)
      .set({
        username,
        passwordEncrypted,
        enabled: input.enabled ? 1 : 0,
        frequency: input.frequency,
        payerMembershipId: input.payerMembershipId,
        participantIdsJson: JSON.stringify(participants),
        updatedAt: now,
        updatedByMembershipId: context.membershipId,
      })
      .where(eq(unipolmoveConfigs.id, existing.id))
      .run();
  } else {
    db.insert(unipolmoveConfigs)
      .values({
        id: uuidv7(),
        familyId: context.familyId,
        username,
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

export interface UnipolmoveSyncResult {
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
  db.update(unipolmoveConfigs)
    .set({ ...values, updatedAt: values.lastRunAt })
    .where(eq(unipolmoveConfigs.id, configId))
    .run();
}

async function delay(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function syncUnipolmove(
  db: AppDatabase,
  familyId: string,
  options: {
    now?: Date;
    client?: UnipolmoveClient;
    skipPdf?: boolean;
  } = {}
): Promise<UnipolmoveSyncResult> {
  const config = rawConfig(db, familyId);
  if (!config) throw new HttpError(404, "UNIPOLMOVE_NOT_CONFIGURED");

  const family = db
    .select({ currency: families.currency })
    .from(families)
    .where(eq(families.id, familyId))
    .get();
  if (!family) throw new HttpError(404, "NOT_FOUND");

  const runAt = (options.now ?? new Date()).toISOString();
  try {
    let client = options.client;
    if (!client) {
      const env = envCredentials();
      const username = config.username || env.username;
      const password = decryptSecret(config.passwordEncrypted) || env.password;
      if (!username) throw new HttpError(422, "UNIPOLMOVE_USERNAME_REQUIRED");
      if (!password) throw new HttpError(422, "UNIPOLMOVE_PASSWORD_REQUIRED");
      client = new UnipolmoveHttpClient(username, password);
    }

    await client.login();
    const contracts = await client.listContracts();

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
      .select({ invoiceNumber: unipolmoveInvoices.invoiceNumber })
      .from(unipolmoveInvoices)
      .where(eq(unipolmoveInvoices.familyId, familyId))
      .all();
    const existing = new Set(existingRows.map((row) => row.invoiceNumber));

    const result: UnipolmoveSyncResult = { imported: 0, skipped: 0, errors: [] };
    const collected: { contractId: string; invoice: UnipolmoveInvoice }[] = [];
    for (const contract of contracts) {
      try {
        const invoices = await client.listInvoices(contract.idContratto);
        for (const invoice of invoices) {
          collected.push({ contractId: contract.idContratto, invoice });
        }
      } catch (error) {
        if (error instanceof UnipolmoveAuthError) throw error;
        const message = error instanceof Error ? error.message : String(error);
        result.errors.push(`Contract ${contract.idContratto}: ${message}`);
      }
    }

    const ordered = [...collected].sort((left, right) => {
      const leftDate = resolveUnipolmoveExpenseDate(left.invoice) ?? "";
      const rightDate = resolveUnipolmoveExpenseDate(right.invoice) ?? "";
      return leftDate.localeCompare(rightDate);
    });

    for (const { contractId, invoice } of ordered) {
      await importInvoice(db, {
        contractId,
        invoice,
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

    patchRunState(db, config.id, {
      lastRunAt: runAt,
      lastStatus: result.errors.length > 0 ? "partial" : "success",
      lastError: result.errors.length > 0 ? result.errors.join("\n").slice(0, 2000) : null,
      lastImportedCount: result.imported,
    });
    return result;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : typeof error === "string" ? error : "Unknown error";
    patchRunState(db, config.id, {
      lastRunAt: runAt,
      lastStatus: "error",
      lastError: message.slice(0, 2000),
      lastImportedCount: 0,
    });
    if (error instanceof HttpError) throw error;
    if (error instanceof UnipolmoveAuthError) throw new HttpError(401, "UNIPOLMOVE_LOGIN_FAILED");
    if (error instanceof UnipolmoveError) throw new HttpError(502, "UNIPOLMOVE_SYNC_FAILED");
    throw new HttpError(502, "UNIPOLMOVE_SYNC_FAILED");
  }
}

async function importInvoice(
  db: AppDatabase,
  input: {
    contractId: string;
    invoice: UnipolmoveInvoice;
    familyId: string;
    currency: string;
    payerMembershipId: string;
    participants: string[];
    membershipId: string | null;
    client: UnipolmoveClient;
    skipPdf: boolean;
    now: string;
    existing: Set<string>;
    result: UnipolmoveSyncResult;
  }
): Promise<void> {
  const invoiceNumber = input.invoice.numeroFattura.trim();
  if (!invoiceNumber || input.existing.has(invoiceNumber)) {
    input.result.skipped += 1;
    return;
  }
  const amountMinor = parseUnipolmoveAmountMinor(input.invoice.importo);
  if (amountMinor <= 0) {
    input.result.skipped += 1;
    return;
  }

  const issueDate = normalizeUnipolmoveDate(input.invoice.dataFattura);
  const pdfGeneratedDate = normalizeUnipolmoveDate(input.invoice.dataGenerazionePdfFattura);
  const expenseDate = resolveUnipolmoveExpenseDate(input.invoice) ?? input.now.slice(0, 10);
  const description = buildUnipolmoveInvoiceDescription(input.invoice);
  const shares = computeShares(amountMinor, input.participants, { mode: "equal" });

  let pdfBytes: Buffer | null = null;
  let pdfFilename: string | null = null;
  if (!input.skipPdf && input.invoice.idDocumento) {
    try {
      const pdf = await input.client.downloadInvoicePdf(
        input.contractId,
        input.invoice.idDocumento
      );
      pdfBytes = pdf.bytes;
      pdfFilename = pdf.filename ?? `fattura-${invoiceNumber}.pdf`;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      input.result.errors.push(`PDF ${invoiceNumber}: ${message}`);
    }
  }

  const expenseId = uuidv7();
  const invoiceId = uuidv7();
  db.transaction((tx) => {
    tx.insert(expenses)
      .values({
        id: expenseId,
        familyId: input.familyId,
        kind: "one_time",
        source: "unipolmove",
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
    tx.insert(unipolmoveInvoices)
      .values({
        id: invoiceId,
        familyId: input.familyId,
        contractId: input.contractId,
        invoiceNumber,
        idDocumento: input.invoice.idDocumento ?? null,
        invoiceStatus: input.invoice.stato ?? null,
        issueDate,
        pdfGeneratedDate,
        billingPeriod: input.invoice.meseCompetenzaFattura ?? null,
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
  input.existing.add(invoiceNumber);
  input.result.imported += 1;
}

export function getUnipolmoveInvoiceForExpense(
  db: AppDatabase,
  familyId: string,
  expenseId: string
):
  | {
      invoiceNumber: string;
      pdfBytes: Buffer | null;
      pdfFilename: string | null;
      description: string;
    }
  | null {
  const row = db
    .select({
      invoiceNumber: unipolmoveInvoices.invoiceNumber,
      pdfBytes: unipolmoveInvoices.pdfBytes,
      pdfFilename: unipolmoveInvoices.pdfFilename,
      description: unipolmoveInvoices.description,
    })
    .from(unipolmoveInvoices)
    .where(
      and(
        eq(unipolmoveInvoices.familyId, familyId),
        eq(unipolmoveInvoices.expenseId, expenseId)
      )
    )
    .get();
  return row ? { ...row, pdfBytes: row.pdfBytes ?? null } : null;
}

export function isUnipolmoveDue(
  lastRunAt: string | null,
  frequency: UnipolmoveConfigInput["frequency"],
  now = new Date()
): boolean {
  if (!lastRunAt) return true;
  const last = new Date(lastRunAt).getTime();
  if (Number.isNaN(last)) return true;
  return now.getTime() - last >= FREQUENCY_MS[frequency];
}

let unipolmoveSyncRunning = false;

export async function runDueUnipolmoveSyncs(
  db: AppDatabase,
  now = new Date()
): Promise<{ checked: number; synced: number }> {
  if (unipolmoveSyncRunning) return { checked: 0, synced: 0 };
  unipolmoveSyncRunning = true;
  try {
    const configs = db
      .select()
      .from(unipolmoveConfigs)
      .where(eq(unipolmoveConfigs.enabled, 1))
      .all();
    let synced = 0;
    for (const config of configs) {
      if (
        !isUnipolmoveDue(config.lastRunAt, unipolmoveFrequencySchema.parse(config.frequency), now)
      ) {
        continue;
      }
      try {
        await syncUnipolmove(db, config.familyId, { now });
        synced += 1;
      } catch (error) {
        console.error(`UnipolMove sync failed for family ${config.familyId}`, error);
      }
    }
    return { checked: configs.length, synced };
  } finally {
    unipolmoveSyncRunning = false;
  }
}
