import { describe, expect, it } from "vitest";
import { computeShares } from "@/server/services/splits";

const A = "member-a";
const B = "member-b";
const C = "member-c";

describe("split allocation", () => {
  it("splits equally with a deterministic remainder", () => {
    const shares = computeShares(100, [A, B, C], { mode: "equal" });
    expect(shares.map((share) => share.shareMinor)).toEqual([34, 33, 33]);
    expect(shares.reduce((sum, share) => sum + share.shareMinor, 0)).toBe(100);
  });

  it("accepts custom amounts that sum exactly", () => {
    const shares = computeShares(100, [A, B], {
      mode: "amounts",
      values: { [A]: 60, [B]: 40 },
    });
    expect(shares).toEqual([
      { membershipId: A, shareMinor: 60 },
      { membershipId: B, shareMinor: 40 },
    ]);
  });

  it("rejects custom amounts that do not sum", () => {
    expect(() =>
      computeShares(100, [A, B], { mode: "amounts", values: { [A]: 60, [B]: 39 } })
    ).toThrow("SHARE_SUM_MISMATCH");
  });

  it("accepts percentages summing to 100", () => {
    const shares = computeShares(1000, [A, B], {
      mode: "percentages",
      values: { [A]: 33.33, [B]: 66.67 },
    });
    expect(shares.reduce((sum, share) => sum + share.shareMinor, 0)).toBe(1000);
  });

  it("rejects percentages that do not sum to 100", () => {
    expect(() =>
      computeShares(1000, [A, B], { mode: "percentages", values: { [A]: 40, [B]: 40 } })
    ).toThrow("SHARE_SUM_MISMATCH");
  });

  it("rejects negative amounts and empty participant lists", () => {
    expect(() =>
      computeShares(100, [A], { mode: "amounts", values: { [A]: -100 } })
    ).toThrow("NEGATIVE_SHARE");
    expect(() => computeShares(100, [], { mode: "equal" })).toThrow("NO_PARTICIPANTS");
  });
});
