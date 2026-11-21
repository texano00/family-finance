import type { AppDatabase } from "@/server/db/client";
import { memberships } from "@/server/db/schema";
import { and, eq } from "drizzle-orm";

/**
 * Household scoping is a data-access contract: every service that reads or writes household data
 * receives the household id first, sourced from the session by route handlers and never from the
 * request body or URL.
 */
export function assertOwnedFamily(
  householdId: string,
  entityFamilyId: string | null | undefined
): asserts entityFamilyId is string {
  // Deliberately indistinguishable from "not found" to avoid cross-family probing.
  if (!entityFamilyId || householdId !== entityFamilyId) {
    throw new Error("NOT_FOUND");
  }
}

export function activeMembershipFilter(householdId: string) {
  return and(eq(memberships.familyId, householdId), eq(memberships.status, "active"));
}

export function assertActiveMembership(
  db: AppDatabase,
  householdId: string,
  membershipId: string
): void {
  const row = db
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.id, membershipId),
        eq(memberships.familyId, householdId),
        eq(memberships.status, "active")
      )
    )
    .get();
  if (!row) throw new Error("PARTICIPANT_NOT_ACTIVE");
}
