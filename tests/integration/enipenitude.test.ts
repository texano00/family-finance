import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDatabase, type TestDatabase } from "../setup";
import { contextFor, seedFamily } from "../factory";
import {
  getEniplenitudeBillForExpense,
  getEniplenitudeConfig,
  saveEniplenitudeConfig,
  syncEniplenitude,
} from "@/server/services/eniplenitude";
import { eniplenitudeConfigs } from "@/server/db/schema";
import { listExpenses, updateExpense, deleteExpense } from "@/server/services/expenses";
import type { EniPlenitudeClient } from "@/server/integrations/enipenitude-client";

let testDb: TestDatabase;

beforeEach(() => {
  testDb = createTestDatabase();
});

function fakeClient(): EniPlenitudeClient {
  return {
    login: async () => undefined,
    listBills: async () => [
      {
        numeroBolletta: "2639257842",
        idFattura: "15874030413",
        emissione: "07/11/2026",
        scadenza: "30/11/2026",
        importo: 170.67,
        periodoCompetenzaFatture: "01/09/2026-31/10/2026",
        statoPagamento: "PAGATA",
      },
    ],
    downloadPdf: async (numero: string) => ({
      bytes: Buffer.from(`%PDF-1.4 test ${numero}`),
      filename: `fattura-${numero}.pdf`,
    }),
  };
}

describe("Eni Plenitude integration", () => {
  it("stores encrypted credentials and imports bills idempotently", async () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob"] });
    const [ada, bob] = family.members;
    const context = {
      familyId: family.familyId,
      currency: family.currency,
      membershipId: ada.membershipId,
    };
    const saved = saveEniplenitudeConfig(testDb.db, context, {
      username: "ada@example.com",
      password: "super-secret-password",
      enabled: true,
      frequency: "daily",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
    });
    expect(saved.hasPassword).toBe(true);
    expect(getEniplenitudeConfig(testDb.db, family.familyId)?.username).toBe("ada@example.com");
    const raw = testDb.db
      .select()
      .from(eniplenitudeConfigs)
      .where(eq(eniplenitudeConfigs.familyId, family.familyId))
      .get();
    expect(raw?.passwordEncrypted).not.toContain("super-secret-password");
    expect(raw?.passwordEncrypted.startsWith("v1:")).toBe(true);

    const first = await syncEniplenitude(testDb.db, family.familyId, {
      client: fakeClient(),
      now: new Date("2026-12-19T10:00:00Z"),
    });
    expect(first.imported).toBe(1);
    expect(first.skipped).toBe(0);

    const ledger = listExpenses(testDb.db, family.familyId);
    expect(ledger.total).toBe(1);
    const expense = ledger.expenses[0];
    expect(expense.source).toBe("enipenitude");
    expect(expense.kind).toBe("one_time");
    expect(expense.description).toBe("Eni Plenitude – Bolletta 09/2026–10/2026");
    expect(expense.amountMinor).toBe(17067);
    expect(expense.expenseDate).toBe("2026-11-07");
    expect(expense.shares.reduce((sum, share) => sum + share.shareMinor, 0)).toBe(17067);

    const bill = getEniplenitudeBillForExpense(testDb.db, family.familyId, expense.id);
    expect(bill?.pdfFilename).toBe("fattura-2639257842.pdf");
    expect(bill?.pdfBytes?.subarray(0, 5).toString()).toBe("%PDF-");

    const config = getEniplenitudeConfig(testDb.db, family.familyId);
    expect(config?.lastStatus).toBe("success");
    expect(config?.lastImportedCount).toBe(1);

    const second = await syncEniplenitude(testDb.db, family.familyId, {
      client: fakeClient(),
      now: new Date("2026-12-19T11:00:00Z"),
    });
    expect(second.imported).toBe(0);
    expect(second.skipped).toBe(1);
    expect(listExpenses(testDb.db, family.familyId).total).toBe(1);
    expect(listExpenses(testDb.db, family.familyId, { manualOnly: true }).total).toBe(0);

    const payload = {
      description: "Hacked",
      amountMinor: 1000,
      expenseDate: "2026-11-07",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
      split: { mode: "equal" as const },
    };
    expect(() => updateExpense(testDb.db, context, expense.id, payload)).toThrow("KIND_NOT_EDITABLE");
    expect(() => deleteExpense(testDb.db, family.familyId, expense.id)).toThrow("KIND_NOT_EDITABLE");
  });

  it("requires a password when creating the integration", () => {
    const family = seedFamily(testDb.db);
    const [ada, bob] = family.members;
    expect(() =>
      saveEniplenitudeConfig(
        testDb.db,
        contextFor(family.familyId, family.currency, ada),
        {
          username: "ada@example.com",
          enabled: true,
          frequency: "daily",
          payerMembershipId: ada.membershipId,
          participants: [ada.membershipId, bob.membershipId],
        }
      )
    ).toThrow("ENIPLENITUDE_PASSWORD_REQUIRED");
  });
});
