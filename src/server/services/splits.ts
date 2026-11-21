import { z } from "zod";
import type { Minor } from "@/lib/money";
import { allocateEqual, allocatePercentages } from "@/lib/money";
import { HttpError } from "@/server/http/errors";

export const splitSchema = z.object({
  mode: z.enum(["equal", "amounts", "percentages"]),
  values: z.record(z.string(), z.number()).optional(),
});

export type SplitInput = z.infer<typeof splitSchema>;

export interface ComputedShare {
  membershipId: string;
  shareMinor: Minor;
}

export function computeShares(
  total: Minor,
  participants: string[],
  split: SplitInput
): ComputedShare[] {
  const unique = Array.from(new Set(participants));
  if (unique.length === 0) throw new HttpError(422, "NO_PARTICIPANTS");

  if (split.mode === "equal") {
    return allocateEqual(total, unique.length).map((shareMinor, index) => ({
      membershipId: unique[index],
      shareMinor,
    }));
  }

  const values = split.values ?? {};
  const valuesTotal = Object.values(values).reduce((sum, value) => sum + value, 0);

  if (split.mode === "amounts") {
    const extraKeys = Object.keys(values).filter((key) => !unique.includes(key));
    if (extraKeys.length > 0) throw new HttpError(422, "SHARE_SUM_MISMATCH");
    const shares = unique.map((membershipId) => values[membershipId] ?? 0);
    if (shares.some((value) => value < 0 || !Number.isInteger(value))) {
      throw new HttpError(422, "NEGATIVE_SHARE");
    }
    const sum = shares.reduce((totalShares, value) => totalShares + value, 0);
    if (sum !== total || valuesTotal !== total) {
      throw new HttpError(422, "SHARE_SUM_MISMATCH");
    }
    return unique.map((membershipId, index) => ({
      membershipId,
      shareMinor: shares[index],
    }));
  }

  // percentages
  const extraKeys = Object.keys(values).filter((key) => !unique.includes(key));
  if (extraKeys.length > 0) throw new HttpError(422, "SHARE_SUM_MISMATCH");
  const percentages = unique.map((membershipId) => values[membershipId] ?? 0);
  if (percentages.some((value) => value < 0)) throw new HttpError(422, "NEGATIVE_SHARE");
  const percentTotal = percentages.reduce((sum, value) => sum + value, 0);
  if (Math.abs(percentTotal - 100) > 0.01) throw new HttpError(422, "SHARE_SUM_MISMATCH");

  return allocatePercentages(total, percentages).map((shareMinor, index) => ({
    membershipId: unique[index],
    shareMinor,
  }));
}
