import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDatabase, type TestDatabase } from "../setup";
import { seedFamily } from "../factory";
import {
  getCoopalleanzaConfig,
  getCoopalleanzaReceiptForExpense,
  saveCoopalleanzaConfig,
  syncCoopalleanza,
} from "@/server/services/coopalleanza";
import {
  CoopSessionExpiredError,
  type CoopAlleanzaClient,
} from "@/server/integrations/coopalleanza-client";
import { coopalleanzaConfigs } from "@/server/db/schema";
import { deleteExpense, listExpenses, updateExpense } from "@/server/services/expenses";

let testDb: TestDatabase;

beforeEach(() => {
  testDb = createTestDatabase();
});

function fakeClient(): CoopAlleanzaClient {
  return {
    listReceipts: async () => [
      {
        id: "0331020202612181030230000001820261218103111",
        transactionId: "00000018",
        userId: "1164902",
        receiptDateRaw: "18/12/2026 10:30:23",
        raw: "Extracoop Centro Nova, Villanova Di Castenaso 18/12/2026 10:30:23 18 Dicembre 2026 - 10:30 Extracoop Centro Nova, Villanova Di Castenaso 7,39 € Visualizza",
      },
    ],
    downloadPdf: async (receiptId: string) => ({
      bytes: Buffer.from(`%PDF-1.4 coop ${receiptId}`),
      filename: `scontrino-${receiptId}.pdf`,
    }),
  };
}

describe("CoopAlleanza integration", () => {
  it("stores encrypted credentials/session and imports receipts idempotently", async () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob"] });
    const [ada, bob] = family.members;
    const context = { familyId: family.familyId, membershipId: ada.membershipId };
    const saved = saveCoopalleanzaConfig(testDb.db, context, {
      username: "ada@example.com",
      password: "coop-password",
      session: JSON.stringify([{ name: "JSESSIONID", value: "cookie-value" }]),
      enabled: true,
      frequency: "daily",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
    });
    expect(saved.hasPassword).toBe(true);
    expect(saved.hasSession).toBe(true);
    expect(saved.sessionUpdatedAt).toBeTruthy();

    const raw = testDb.db
      .select()
      .from(coopalleanzaConfigs)
      .where(eq(coopalleanzaConfigs.familyId, family.familyId))
      .get();
    expect(raw?.sessionEncrypted).not.toContain("cookie-value");
    expect(raw?.sessionEncrypted?.startsWith("v1:")).toBe(true);

    const first = await syncCoopalleanza(testDb.db, family.familyId, {
      client: fakeClient(),
      now: new Date("2026-12-20T08:00:00Z"),
    });
    expect(first.imported).toBe(1);
    expect(first.skipped).toBe(0);

    const ledger = listExpenses(testDb.db, family.familyId);
    expect(ledger.total).toBe(1);
    const expense = ledger.expenses[0];
    expect(expense.source).toBe("coopalleanza");
    expect(expense.kind).toBe("one_time");
    expect(expense.description).toBe(
      "Coop Alleanza – Extracoop Centro Nova, Villanova Di Castenaso – 18/12/2026"
    );
    expect(expense.amountMinor).toBe(739);
    expect(expense.expenseDate).toBe("2026-12-18");
    expect(expense.shares.reduce((sum, share) => sum + share.shareMinor, 0)).toBe(739);

    const receipt = getCoopalleanzaReceiptForExpense(testDb.db, family.familyId, expense.id);
    expect(receipt?.pdfFilename).toBe(
      "scontrino-0331020202612181030230000001820261218103111.pdf"
    );
    expect(receipt?.pdfBytes?.subarray(0, 5).toString()).toBe("%PDF-");

    const config = getCoopalleanzaConfig(testDb.db, family.familyId);
    expect(config?.lastStatus).toBe("success");
    expect(config?.lastImportedCount).toBe(1);

    const second = await syncCoopalleanza(testDb.db, family.familyId, {
      client: fakeClient(),
      now: new Date("2026-12-20T09:00:00Z"),
    });
    expect(second.imported).toBe(0);
    expect(second.skipped).toBe(1);
    expect(listExpenses(testDb.db, family.familyId).total).toBe(1);
    expect(listExpenses(testDb.db, family.familyId, { manualOnly: true }).total).toBe(0);

    const payload = {
      description: "Hacked",
      amountMinor: 100,
      expenseDate: "2026-12-18",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
      split: { mode: "equal" as const },
    };
    expect(() =>
      updateExpense(testDb.db, { ...context, currency: family.currency }, expense.id, payload)
    ).toThrow("KIND_NOT_EDITABLE");
    expect(() => deleteExpense(testDb.db, family.familyId, expense.id)).toThrow(
      "KIND_NOT_EDITABLE"
    );
  });

  it("reports a missing or expired temporary session clearly", async () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob"] });
    const [ada, bob] = family.members;
    const context = { familyId: family.familyId, membershipId: ada.membershipId };
    saveCoopalleanzaConfig(testDb.db, context, {
      username: "ada@example.com",
      password: "coop-password",
      enabled: true,
      frequency: "daily",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
    });
    await expect(syncCoopalleanza(testDb.db, family.familyId)).rejects.toThrow(
      "COOP_SESSION_REQUIRED"
    );

    saveCoopalleanzaConfig(testDb.db, context, {
      username: "ada@example.com",
      password: "coop-password",
      session: "JSESSIONID=expired",
      enabled: true,
      frequency: "daily",
      payerMembershipId: ada.membershipId,
      participants: [ada.membershipId, bob.membershipId],
    });
    const expiredClient: CoopAlleanzaClient = {
      listReceipts: async () => {
        throw new CoopSessionExpiredError();
      },
      downloadPdf: async () => {
        throw new CoopSessionExpiredError();
      },
    };
    await expect(
      syncCoopalleanza(testDb.db, family.familyId, { client: expiredClient })
    ).rejects.toThrow("COOP_SESSION_EXPIRED");
    const config = getCoopalleanzaConfig(testDb.db, family.familyId);
    expect(config?.lastStatus).toBe("error");
    expect(config?.lastError).toContain("session expired");
  });
});
