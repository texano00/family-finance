import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { memberships, sessions, users, families } from "@/server/db/schema";
import { randomToken } from "@/server/db/ids";

const SESSION_TTL_DAYS = 30;
const TOUCH_THRESHOLD_DAYS = 15;

function addDays(date: Date, days: number): string {
  return new Date(date.getTime() + days * 86_400_000).toISOString();
}

export interface SessionUser {
  sessionId: string;
  userId: string;
  email: string;
  displayName: string;
}

export interface MembershipContext {
  membershipId: string;
  role: "admin" | "member";
  familyId: string;
  familyName: string;
  currency: string;
}

export function createSession(db: AppDatabase, userId: string, now = new Date()): string {
  const sessionId = randomToken(32);
  db.insert(sessions)
    .values({
      id: sessionId,
      userId,
      expiresAt: addDays(now, SESSION_TTL_DAYS),
      lastUsedAt: now.toISOString(),
      createdAt: now.toISOString(),
    })
    .run();
  return sessionId;
}

export function findSessionUser(
  db: AppDatabase,
  sessionId: string,
  now = new Date()
): SessionUser | null {
  const row = db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      lastUsedAt: sessions.lastUsedAt,
      userId: users.id,
      email: users.email,
      displayName: users.displayName,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, sessionId))
    .get();

  if (!row) return null;
  if (new Date(row.expiresAt).getTime() <= now.getTime()) {
    db.delete(sessions).where(eq(sessions.id, sessionId)).run();
    return null;
  }

  const remainingMs = new Date(row.expiresAt).getTime() - now.getTime();
  if (remainingMs < TOUCH_THRESHOLD_DAYS * 86_400_000) {
    db.update(sessions)
      .set({ lastUsedAt: now.toISOString(), expiresAt: addDays(now, SESSION_TTL_DAYS) })
      .where(eq(sessions.id, sessionId))
      .run();
  }

  return {
    sessionId: row.sessionId,
    userId: row.userId,
    email: row.email,
    displayName: row.displayName,
  };
}

export function findActiveMembership(
  db: AppDatabase,
  userId: string
): MembershipContext | null {
  const row = db
    .select({
      membershipId: memberships.id,
      role: memberships.role,
      familyId: families.id,
      familyName: families.name,
      currency: families.currency,
    })
    .from(memberships)
    .innerJoin(families, eq(families.id, memberships.familyId))
    .where(and(eq(memberships.userId, userId), eq(memberships.status, "active")))
    .get();

  if (!row) return null;
  return {
    membershipId: row.membershipId,
    role: row.role === "admin" ? "admin" : "member",
    familyId: row.familyId,
    familyName: row.familyName,
    currency: row.currency,
  };
}

export function deleteSession(db: AppDatabase, sessionId: string): void {
  db.delete(sessions).where(eq(sessions.id, sessionId)).run();
}

export function deleteUserSessions(db: AppDatabase, userId: string): void {
  db.delete(sessions).where(eq(sessions.userId, userId)).run();
}
