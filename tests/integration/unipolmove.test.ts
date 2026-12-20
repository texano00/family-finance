import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDatabase, type TestDatabase } from "../setup";
import { seedFamily } from "../factory";
import {
  getUnipolmoveConfig,
  getUnipolmoveInvoiceForExpense,
  saveUnipolmoveConfig,
  syncUnipolmove,
} from "@/server/services/unipolmove";
import {
  UnipolmoveAuthError,
  type UnipolmoveClient,
} from "@/server/integrations/unipolmove-client";
import { unipolmoveConfigs } from "@/server/db/schema";
import { deleteExpense, listExpenses, updateExpense } from "@/server/services/expenses";

let testDb: TestDatabase;
let originalUsername: string | undefined;
let originalPassword: string | undefined;

beforeEach(() => {
  testDb = createTestDatabase();
  originalUsername = process.env.UNIPOLMOVE_USERNAME;
  originalPassword = process.env.UNIPOLMOVE_PASSWORD;
  delete process.env.UNIPOLMOVE_USERNAME;
  delete process.env.UNIPOLMOVE_PASSWORD;
});

afterEach(() => {
  if (originalUsername === undefined) delete process.env.UNIPOLMOVE_USERNAME;
  else process.env.UNIPOLMOVE_USERNAME = originalUsername;
  if (originalPassword === undefined) delete process.env.UNIPOLMOVE_PASSWORD;
  else process.env.UNIPOLMOVE_PASSWORD = originalPassword;
});

function fakeClient(options: { pdfFailureFor?: string } = {}): UnipolmoveClient {
  return {
    login: async () => undefined,
    listContracts: async () => [
      {
        idContratto: "P000254149",
        stato: "ATTIVO",
        targhe: [{ idDispositivo: "55277519", targa: "GV981GM" }],
      },
    ],
    listInvoices: async (contractId: string) =>
      contractId === "P000254149"
        ? [
            {
              numeroFattura: "916571714",
              importo: "38.1",
              stato: "DA_ADDEBITARE",
              idDocumento: "{50243AA2-0000-C31B-BEF9-D8F97F728AAA}",
              dataFattura: "2026-12-01",
              dataGenerazionePdfFattura: "2026-12-03",
              meseCompetenzaFattura: "2026-11",
            },
            {
              numeroFattura: "900000001",
              importo: "12.50",
              stato: "ADDEBITATO",
              dataFattura: "2026-10-01",
            },
          ]
        : [],
    downloadInvoicePdf: async (contractId: string, idDocumento: string) => {
      if (options.pdfFailureFor && idDocumento.includes(options.pdfFailureFor)) {
        throw new Error("boom");
      }
      return {
        bytes: Buffer.from(`%PDF-1.4 unipol ${idDocumento}`),
        filename: `Document_${contractId}_916571714.pdf`,
      };
    },
  };
}

describe("UnipolMove integration", () => {
  it("uses env credentials by default and imports invoices idempotently", async () => {
    process.env.UNIPOLMOVE_USERNAME = "ada@example.com";
    process.env.UNIPOLMOVE_PASSWORD = "env-password";
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob"] });
    const [ada, bob] = family.members;
    const context = { familyId: family.familyId, membershipId: ada.membershipId };

    const saved = saveUnipolmoveConfig(testDb.db, context, {
      enabled: true,
      frequency: "daily",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
    });
    expect(saved.username).toBe("ada@example.com");
    expect(saved.hasPassword).toBe(true);

    const raw = testDb.db
      .select()
      .from(unipolmoveConfigs)
      .where(eq(unipolmoveConfigs.familyId, family.familyId))
      .get();
    expect(raw?.passwordEncrypted).not.toContain("env-password");
    expect(raw?.passwordEncrypted.startsWith("v1:")).toBe(true);

    const first = await syncUnipolmove(testDb.db, family.familyId, {
      client: fakeClient(),
      now: new Date("2026-12-20T08:00:00Z"),
    });
    expect(first.imported).toBe(2);
    expect(first.skipped).toBe(0);
    expect(first.errors).toEqual([]);

    const ledger = listExpenses(testDb.db, family.familyId);
    expect(ledger.total).toBe(2);
    const toll = ledger.expenses.find(
      (expense) => expense.description === "UnipolMove – Pedaggio 11/2026"
    )!;
    expect(toll.source).toBe("unipolmove");
    expect(toll.kind).toBe("one_time");
    expect(toll.amountMinor).toBe(3810);
    expect(toll.expenseDate).toBe("2026-11-30");
    expect(toll.shares.reduce((sum, share) => sum + share.shareMinor, 0)).toBe(3810);
    expect(toll.shares.map((share) => share.shareMinor).sort()).toEqual([1905, 1905]);

    const older = ledger.expenses.find(
      (expense) => expense.description === "UnipolMove – Pedaggio 10/2026"
    )!;
    expect(older.amountMinor).toBe(1250);
    expect(older.expenseDate).toBe("2026-10-01");

    const invoice = getUnipolmoveInvoiceForExpense(testDb.db, family.familyId, toll.id);
    expect(invoice?.invoiceNumber).toBe("916571714");
    expect(invoice?.pdfFilename).toBe("Document_P000254149_916571714.pdf");
    expect(invoice?.pdfBytes?.subarray(0, 5).toString()).toBe("%PDF-");

    const olderInvoice = getUnipolmoveInvoiceForExpense(testDb.db, family.familyId, older.id);
    expect(olderInvoice?.invoiceNumber).toBe("900000001");
    expect(olderInvoice?.pdfBytes).toBeNull();

    const config = getUnipolmoveConfig(testDb.db, family.familyId);
    expect(config?.lastStatus).toBe("success");
    expect(config?.lastImportedCount).toBe(2);

    const second = await syncUnipolmove(testDb.db, family.familyId, {
      client: fakeClient(),
      now: new Date("2026-12-20T09:00:00Z"),
    });
    expect(second.imported).toBe(0);
    expect(second.skipped).toBe(2);
    expect(listExpenses(testDb.db, family.familyId).total).toBe(2);
    expect(listExpenses(testDb.db, family.familyId, { manualOnly: true }).total).toBe(0);

    const payload = {
      description: "Hacked",
      amountMinor: 100,
      expenseDate: "2026-11-30",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
      split: { mode: "equal" as const },
    };
    expect(() =>
      updateExpense(
        testDb.db,
        { ...context, currency: family.currency },
        toll.id,
        payload
      )
    ).toThrow("KIND_NOT_EDITABLE");
    expect(() => deleteExpense(testDb.db, family.familyId, toll.id)).toThrow("KIND_NOT_EDITABLE");

    delete process.env.UNIPOLMOVE_PASSWORD;
    const updated = saveUnipolmoveConfig(testDb.db, context, {
      username: "ada2@example.com",
      enabled: true,
      frequency: "weekly",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
    });
    expect(updated.username).toBe("ada2@example.com");
    expect(updated.hasPassword).toBe(true);
  });

  it("requires username and password when no env credentials exist", () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob"] });
    const [ada, bob] = family.members;
    const context = { familyId: family.familyId, membershipId: ada.membershipId };

    expect(() =>
      saveUnipolmoveConfig(testDb.db, context, {
        enabled: true,
        frequency: "daily",
        payerMembershipId: ada.membershipId,
        participants: [ada.membershipId, bob.membershipId],
      })
    ).toThrow("UNIPOLMOVE_USERNAME_REQUIRED");

    expect(() =>
      saveUnipolmoveConfig(testDb.db, context, {
        username: "ada@example.com",
        enabled: true,
        frequency: "daily",
        payerMembershipId: ada.membershipId,
        participants: [ada.membershipId, bob.membershipId],
      })
    ).toThrow("UNIPOLMOVE_PASSWORD_REQUIRED");
  });

  it("maps login failures and partial PDF failures clearly", async () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob"] });
    const [ada, bob] = family.members;
    const context = { familyId: family.familyId, membershipId: ada.membershipId };
    saveUnipolmoveConfig(testDb.db, context, {
      username: "ada@example.com",
      password: "unipol-password",
      enabled: true,
      frequency: "daily",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
    });

    const authClient: UnipolmoveClient = {
      ...fakeClient(),
      login: async () => {
        throw new UnipolmoveAuthError("login: HTTP 401");
      },
    };
    await expect(
      syncUnipolmove(testDb.db, family.familyId, { client: authClient })
    ).rejects.toThrow("UNIPOLMOVE_LOGIN_FAILED");
    const failedConfig = getUnipolmoveConfig(testDb.db, family.familyId);
    expect(failedConfig?.lastStatus).toBe("error");
    expect(failedConfig?.lastError).toContain("login");

    const partial = await syncUnipolmove(testDb.db, family.familyId, {
      client: fakeClient({ pdfFailureFor: "50243AA2" }),
      now: new Date("2026-12-20T08:00:00Z"),
    });
    expect(partial.imported).toBe(2);
    expect(partial.errors).toHaveLength(1);
    expect(partial.errors[0]).toContain("PDF 916571714");
    const partialConfig = getUnipolmoveConfig(testDb.db, family.familyId);
    expect(partialConfig?.lastStatus).toBe("partial");
    expect(partialConfig?.lastError).toContain("boom");
  });
});
