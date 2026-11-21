import { z } from "zod";
import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { families, memberships } from "@/server/db/schema";
import { uuidv7 } from "@/server/db/ids";
import { HttpError } from "@/server/http/errors";
import { isValidCurrencyCode } from "@/lib/currencies";
import { userHasActiveMembership } from "./auth";

export const createFamilySchema = z.object({
  name: z.string().trim().min(1).max(80),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .refine(isValidCurrencyCode, "INVALID_CURRENCY"),
});

export interface CreatedFamily {
  familyId: string;
  membershipId: string;
}

export function createFamily(db: AppDatabase, userId: string, input: unknown): CreatedFamily {
  const data = createFamilySchema.parse(input);
  if (userHasActiveMembership(db, userId)) {
    throw new HttpError(409, "ALREADY_IN_FAMILY");
  }

  const familyId = uuidv7();
  const membershipId = uuidv7();
  const now = new Date().toISOString();

  db.transaction((tx) => {
    tx.insert(families)
      .values({
        id: familyId,
        name: data.name,
        currency: data.currency,
        createdByUserId: userId,
        createdAt: now,
      })
      .run();
    tx.insert(memberships)
      .values({
        id: membershipId,
        familyId,
        userId,
        role: "admin",
        status: "active",
        joinedAt: now,
        removedAt: null,
      })
      .run();
  });

  return { familyId, membershipId };
}

export function getFamily(db: AppDatabase, familyId: string) {
  return db.select().from(families).where(eq(families.id, familyId)).get() ?? null;
}
