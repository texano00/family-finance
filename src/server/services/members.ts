import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { memberships, users } from "@/server/db/schema";
import { HttpError } from "@/server/http/errors";
import { deleteUserSessions } from "@/server/auth/session-store";
import { listInvitations } from "./invitations";

export type Role = "admin" | "member";

export interface MemberRow {
  id: string;
  displayName: string;
  email: string;
  role: Role;
  status: "active" | "removed";
  joinedAt: string;
}

export function listMembers(db: AppDatabase, familyId: string): MemberRow[] {
  return db
    .select({
      id: memberships.id,
      displayName: users.displayName,
      email: users.email,
      role: memberships.role,
      status: memberships.status,
      joinedAt: memberships.joinedAt,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.familyId, familyId))
    .all()
    .map((row) => ({
      ...row,
      role: row.role === "admin" ? "admin" : "member",
      status: row.status === "active" ? "active" : "removed",
    }));
}

export function listFamilyDirectory(db: AppDatabase, familyId: string) {
  return { members: listMembers(db, familyId), invitations: listInvitations(db, familyId) };
}

function countActiveAdmins(db: AppDatabase, familyId: string): number {
  return db
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.familyId, familyId),
        eq(memberships.status, "active"),
        eq(memberships.role, "admin")
      )
    )
    .all().length;
}

export function changeRole(
  db: AppDatabase,
  familyId: string,
  targetMembershipId: string,
  role: Role
): void {
  const target = db
    .select()
    .from(memberships)
    .where(and(eq(memberships.id, targetMembershipId), eq(memberships.familyId, familyId)))
    .get();
  if (!target || target.status !== "active") throw new HttpError(404, "NOT_FOUND");

  if (target.role === "admin" && role === "member" && countActiveAdmins(db, familyId) <= 1) {
    throw new HttpError(409, "LAST_ADMIN");
  }
  db.update(memberships)
    .set({ role })
    .where(eq(memberships.id, targetMembershipId))
    .run();
}

export function removeMember(
  db: AppDatabase,
  familyId: string,
  targetMembershipId: string
): void {
  const target = db
    .select()
    .from(memberships)
    .where(and(eq(memberships.id, targetMembershipId), eq(memberships.familyId, familyId)))
    .get();
  if (!target || target.status !== "active") throw new HttpError(404, "NOT_FOUND");

  if (target.role === "admin" && countActiveAdmins(db, familyId) <= 1) {
    throw new HttpError(409, "LAST_ADMIN");
  }

  db.transaction((tx) => {
    tx.update(memberships)
      .set({ status: "removed", removedAt: new Date().toISOString() })
      .where(eq(memberships.id, targetMembershipId))
      .run();
  });
  // Access ends immediately: all of the user's sessions are revoked.
  deleteUserSessions(db, target.userId);
}
