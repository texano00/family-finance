import { describe, expect, it } from "vitest";
import {
  UnipolmoveError,
  buildUnipolmoveInvoiceDescription,
  buildUnipolmoveInvoicePdfUrl,
  competenceMonthLabel,
  endOfCompetenceMonth,
  normalizeUnipolmoveDate,
  parseUnipolmoveAmountMinor,
  parseUnipolmoveContracts,
  parseUnipolmoveInvoiceList,
  resolveUnipolmoveExpenseDate,
} from "@/server/integrations/unipolmove-client";
import { isUnipolmoveDue } from "@/server/services/unipolmove";

describe("UnipolMove helpers", () => {
  it("parses invoice amounts and dates", () => {
    expect(parseUnipolmoveAmountMinor("38.1")).toBe(3810);
    expect(parseUnipolmoveAmountMinor("38,10")).toBe(3810);
    expect(parseUnipolmoveAmountMinor(12.5)).toBe(1250);
    expect(parseUnipolmoveAmountMinor("0.0")).toBe(0);
    expect(parseUnipolmoveAmountMinor("bad")).toBe(0);
    expect(parseUnipolmoveAmountMinor(-5)).toBe(0);

    expect(normalizeUnipolmoveDate("2026-12-01")).toBe("2026-12-01");
    expect(normalizeUnipolmoveDate("bad")).toBeNull();
    expect(competenceMonthLabel("2026-11")).toBe("11/2026");
    expect(competenceMonthLabel("2026-11-30")).toBeNull();
    expect(endOfCompetenceMonth("2026-11")).toBe("2026-11-30");
    expect(endOfCompetenceMonth("2026-12")).toBe("2026-12-31");
    expect(endOfCompetenceMonth("2024-02")).toBe("2024-02-29");
    expect(endOfCompetenceMonth("2026-13")).toBeNull();
  });

  it("resolves expense date and description from the competence month", () => {
    const invoice = {
      numeroFattura: "916571714",
      dataFattura: "2026-12-01",
      meseCompetenzaFattura: "2026-11",
    };
    expect(resolveUnipolmoveExpenseDate(invoice)).toBe("2026-11-30");
    expect(buildUnipolmoveInvoiceDescription(invoice)).toBe("UnipolMove – Pedaggio 11/2026");

    expect(resolveUnipolmoveExpenseDate({ numeroFattura: "1", dataFattura: "2026-10-01" })).toBe(
      "2026-10-01"
    );
    expect(
      buildUnipolmoveInvoiceDescription({ numeroFattura: "1", dataFattura: "2026-10-01" })
    ).toBe("UnipolMove – Pedaggio 10/2026");
    expect(buildUnipolmoveInvoiceDescription({ numeroFattura: "42" })).toBe(
      "UnipolMove – Pedaggio 42"
    );
    expect(resolveUnipolmoveExpenseDate({ numeroFattura: "42" })).toBeNull();
  });

  it("URL-encodes document ids including braces", () => {
    expect(
      buildUnipolmoveInvoicePdfUrl("P000254149", "{50243AA2-0000-C31B-BEF9-D8F97F728AAA}")
    ).toBe(
      "https://www.unipolmove.it/api/us/prv/tpd/telepedaggio-us/post-vendita/v1/contratti/P000254149/fatture/id/%7B50243AA2-0000-C31B-BEF9-D8F97F728AAA%7D"
    );
  });

  it("parses contracts and invoice lists defensively", () => {
    const contracts = parseUnipolmoveContracts({
      contratti: [
        {
          idContratto: "P000254149",
          stato: "ATTIVO",
          targhe: [{ idDispositivo: "55277519", targa: "GV981GM", tipologia: "OBU_PRINCIPALE" }],
        },
        { stato: "ATTIVO" },
      ],
    });
    expect(contracts).toHaveLength(1);
    expect(contracts[0].idContratto).toBe("P000254149");
    expect(contracts[0].targhe[0].targa).toBe("GV981GM");
    expect(() => parseUnipolmoveContracts({})).toThrow(UnipolmoveError);

    const invoices = parseUnipolmoveInvoiceList({
      invoiceList: [
        {
          numeroFattura: "916571714",
          importo: "38.1",
          stato: "DA_ADDEBITARE",
          idDocumento: "{50243AA2-0000-C31B-BEF9-D8F97F728AAA}",
          dataFattura: "2026-12-01",
          dataGenerazionePdfFattura: "2026-12-03",
          meseCompetenzaFattura: "2026-11",
        },
        { importo: "10" },
      ],
    });
    expect(invoices).toHaveLength(1);
    expect(invoices[0]).toMatchObject({
      numeroFattura: "916571714",
      importo: "38.1",
      meseCompetenzaFattura: "2026-11",
    });
    expect(() => parseUnipolmoveInvoiceList({})).toThrow(UnipolmoveError);
  });

  it("decides when the next sync is due", () => {
    const now = new Date("2026-12-20T12:00:00Z");
    expect(isUnipolmoveDue(null, "daily", now)).toBe(true);
    expect(isUnipolmoveDue("2026-12-20T11:00:00Z", "daily", now)).toBe(false);
    expect(isUnipolmoveDue("2026-12-19T11:00:00Z", "daily", now)).toBe(true);
    expect(isUnipolmoveDue("2026-12-20T10:30:00Z", "hourly", now)).toBe(true);
  });
});
