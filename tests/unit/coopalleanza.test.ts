import { describe, expect, it } from "vitest";
import {
  CoopError,
  buildCoopReceiptDescription,
  normalizeCoopSessionInput,
  parseCoopReceiptAmountMinor,
  parseCoopReceiptDate,
  parseCoopReceiptStore,
  parseCoopReceiptsHtml,
} from "@/server/integrations/coopalleanza-client";

const SAMPLE_HTML = `
<div class="scontrini-list-item" data-id="019101320" data-id-transazione="00000133" data-userid="1164902" data-date-scontrino="16/12/2026 14:43:30">
  Bologna - San Ruffillo, Bologna 16/12/2026 14:43:30 16 Dicembre 2026 - 14:43 Bologna - San Ruffillo, Bologna 78,63 € Visualizza
</div>
<div class="scontrini-list-item mobile" data-id="019101320" data-id-transazione="00000133" data-userid="1164902" data-date-scontrino="16/12/2026 14:43:30">
  Bologna - San Ruffillo, Bologna 16/12/2026 14:43:30 16 Dicembre 2026 - 14:43 Bologna - San Ruffillo, Bologna 78,63 € Visualizza
</div>
<div class="scontrini-list-item" data-id="033102020" data-id-transazione="00000018" data-userid="1164902" data-date-scontrino="18/12/2026 10:30:23">
  Extracoop Centro Nova, Villanova Di Castenaso 18/12/2026 10:30:23 18 Dicembre 2026 - 10:30 Extracoop Centro Nova, Villanova Di Castenaso 7,39 € Visualizza
</div>
`;

describe("CoopAlleanza helpers", () => {
  it("parses and deduplicates receipt list markup", () => {
    const receipts = parseCoopReceiptsHtml(SAMPLE_HTML);
    expect(receipts).toHaveLength(2);
    expect(receipts[0].id).toBe("019101320");
    expect(receipts[0].transactionId).toBe("00000133");
    expect(receipts[0].receiptDateRaw).toBe("16/12/2026 14:43:30");
  });

  it("extracts date, amount, store and description", () => {
    const receipts = parseCoopReceiptsHtml(SAMPLE_HTML);
    const receipt = receipts[1];
    expect(parseCoopReceiptDate(receipt.receiptDateRaw)).toBe("2026-12-18");
    expect(parseCoopReceiptAmountMinor(receipt.raw)).toBe(739);
    const store = parseCoopReceiptStore(receipt.raw);
    expect(store).toBe("Extracoop Centro Nova, Villanova Di Castenaso");
    expect(buildCoopReceiptDescription(store, "2026-12-18")).toBe(
      "Coop Alleanza – Extracoop Centro Nova, Villanova Di Castenaso – 18/12/2026"
    );
    expect(buildCoopReceiptDescription("Negozio non disponibile", "2026-12-18")).toBe(
      "Coop Alleanza – Scontrino 18/12/2026"
    );
  });

  it("normalizes temporary session cookies from all supported formats", () => {
    const fromArray = normalizeCoopSessionInput(
      JSON.stringify([
        { name: "JSESSIONID", value: "abc" },
        { name: "loginToken", value: "jwt" },
      ])
    );
    expect(fromArray).toBe("JSESSIONID=abc; loginToken=jwt");
    expect(normalizeCoopSessionInput('{"JSESSIONID":"abc","rememberMe":"true"}')).toBe(
      "JSESSIONID=abc; rememberMe=true"
    );
    expect(normalizeCoopSessionInput("JSESSIONID=abc; loginToken=jwt")).toBe(
      "JSESSIONID=abc; loginToken=jwt"
    );
    expect(() => normalizeCoopSessionInput("")).toThrow(CoopError);
    expect(() => normalizeCoopSessionInput("not-a-cookie")).toThrow(CoopError);
  });
});
