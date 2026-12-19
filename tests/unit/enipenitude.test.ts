import { describe, expect, it } from "vitest";
import {
  billingPeriodLabel,
  buildBillDescription,
  parseBillAmountMinor,
  parseDdMmYyyyToISO,
} from "@/server/integrations/enipenitude-client";
import { isEniplenitudeDue } from "@/server/services/eniplenitude";

describe("Eni Plenitude helpers", () => {
  it("parses Italian bill dates and amounts", () => {
    expect(parseDdMmYyyyToISO("07/11/2026")).toBe("2026-11-07");
    expect(parseDdMmYyyyToISO("30/11/2026")).toBe("2026-11-30");
    expect(parseDdMmYyyyToISO("invalid")).toBeNull();
    expect(parseBillAmountMinor(170.67)).toBe(17067);
    expect(parseBillAmountMinor("170,67")).toBe(17067);
    expect(parseBillAmountMinor("0.0")).toBe(0);
    expect(parseBillAmountMinor("bad")).toBe(0);
  });

  it("builds a description with the reference month or billing period", () => {
    expect(billingPeriodLabel("01/09/2026-31/10/2026")).toBe("09/2026–10/2026");
    expect(billingPeriodLabel("01/11/2026-30/11/2026")).toBe("11/2026");
    expect(
      buildBillDescription({
        numeroBolletta: "1",
        emissione: "07/11/2026",
        periodoCompetenzaFatture: "01/09/2026-31/10/2026",
      })
    ).toBe("Eni Plenitude – Bolletta 09/2026–10/2026");
    expect(
      buildBillDescription({ numeroBolletta: "2", emissione: "07/11/2026" })
    ).toBe("Eni Plenitude – Bolletta 11/2026");
  });

  it("decides when the next sync is due", () => {
    const now = new Date("2026-12-19T12:00:00Z");
    expect(isEniplenitudeDue(null, "daily", now)).toBe(true);
    expect(isEniplenitudeDue("2026-12-19T11:00:00Z", "daily", now)).toBe(false);
    expect(isEniplenitudeDue("2026-12-18T11:00:00Z", "daily", now)).toBe(true);
    expect(isEniplenitudeDue("2026-12-19T10:30:00Z", "hourly", now)).toBe(true);
  });
});
