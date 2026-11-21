import { createHash } from "node:crypto";
import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { families, invitations, memberships, users } from "@/server/db/schema";
import { randomToken, uuidv7 } from "@/server/db/ids";
import { HttpError } from "@/server/http/errors";
import { hashPassword } from "@/server/auth/password";
import { createSession } from "@/server/auth/session-store";
import { sendInvitationEmail } from "@/server/email";
import { signupSchema } from "./auth";

const INVITATION_TTL_DAYS = 7;

export const createInvitationSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
});

export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";

export function deriveStatus(
  row: { acceptedAt: string | null; revokedAt: string | null; expiresAt: string },
  now = new Date()
): InvitationStatus {
  if (row.acceptedAt) return "accepted";
  if (row.revokedAt) return "revoked";
  if (new Date(row.expiresAt).getTime() <= now.getTime()) return "expired";
  return "pending";
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface CreateInvitationResult {
  id: string;
  email: string;
  expiresAt: string;
  inviteUrl: string;
  token: string;
}

export function createInvitation(
  db: AppDatabase,
  context: { familyId: string; membershipId: string },
  input: unknown
): CreateInvitationResult {
  const data = createInvitationSchema.parse(input);
  const now = new Date();

  const activeMember = db
    .select({ id: memberships.id })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(
      and(
        eq(memberships.familyId, context.familyId),
        eq(memberships.status, "active"),
        eq(users.email, data.email)
      )
    )
    .get();
  if (activeMember) throw new HttpError(409, "ALREADY_ACTIVE");

  const pending = db
    .select({ id: invitations.id })
    .from(invitations)
    .where(
      and(
        eq(invitations.familyId, context.familyId),
        eq(invitations.email, data.email),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt)
      )
    )
    .all();
  if (pending.length > 0) throw new HttpError(409, "PENDING_EXISTS");

  const existingUser = db.select().from(users).where(eq(users.email, data.email)).get();
  if (existingUser) {
    const otherMembership = db
      .select({ id: memberships.id })
      .from(memberships)
      .where(and(eq(memberships.userId, existingUser.id), eq(memberships.status, "active")))
      .get();
    if (otherMembership) throw new HttpError(409, "EMAIL_IN_OTHER_FAMILY");
  }

  const token = randomToken(32);
  const id = uuidv7();
  const expiresAt = new Date(now.getTime() + INVITATION_TTL_DAYS * 86_400_000).toISOString();

  db.insert(invitations)
    .values({
      id,
      familyId: context.familyId,
      email: data.email,
      tokenHash: hashToken(token),
      invitedByMembershipId: context.membershipId,
      expiresAt,
      acceptedAt: null,
      revokedAt: null,
      createdAt: now.toISOString(),
    })
    .run();

  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  const inviteUrl = `${appUrl}/invite/${token}`;

  const inviter = db
    .select({ language: users.language, displayName: users.displayName })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.id, context.membershipId))
    .get();

  void sendInvitationEmail({
    to: data.email,
    familyName: db
      .select({ name: families.name })
      .from(families)
      .where(eq(families.id, context.familyId))
      .get()?.name ?? "",
    inviterName: inviter?.displayName ?? "",
    url: inviteUrl,
    expiresAt,
    locale: inviter?.language ?? "en",
  });

  return { id, email: data.email, expiresAt, inviteUrl, token };
}

export interface InvitationLookup {
  id: string;
  familyId: string;
  familyName: string;
  email: string;
  expiresAt: string;
  status: InvitationStatus;
  inviterName: string;
}

export function findInvitationByToken(db: AppDatabase, token: string): InvitationLookup | null {
  const row = db
    .select({
      id: invitations.id,
      familyId: invitations.familyId,
      familyName: families.name,
      email: invitations.email,
      expiresAt: invitations.expiresAt,
      acceptedAt: invitations.acceptedAt,
      revokedAt: invitations.revokedAt,
      inviterName: users.displayName,
    })
    .from(invitations)
    .innerJoin(families, eq(families.id, invitations.familyId))
    .innerJoin(memberships, eq(memberships.id, invitations.invitedByMembershipId))
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(invitations.tokenHash, hashToken(token)))
    .get();

  if (!row) return null;
  return {
    id: row.id,
    familyId: row.familyId,
    familyName: row.familyName,
    email: row.email,
    expiresAt: row.expiresAt,
    status: deriveStatus(row),
    inviterName: row.inviterName,
  };
}

export const acceptInvitationSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  password: z.string().min(10).max(200).optional(),
});

export async function acceptInvitation(
  db: AppDatabase,
  token: string,
  input: unknown,
  authenticatedUserId?: string
): Promise<{ userId: string; sessionId: string | null; familyId: string }> {
  const invitation = findInvitationByToken(db, token);
  if (!invitation || invitation.status !== "pending") {
    throw new HttpError(404, "INVALID_INVITATION");
  }
  const data = acceptInvitationSchema.parse(input ?? {});
  const now = new Date().toISOString();

  const existingUser = db.select().from(users).where(eq(users.email, invitation.email)).get();
  let userId: string;
  let sessionId: string | null = null;

  if (existingUser) {
    if (authenticatedUserId !== existingUser.id) {
      throw new HttpError(401, "ACCOUNT_EXISTS");
    }
    userId = existingUser.id;
  } else {
    const parsed = signupSchema.omit({ email: true }).parse({
      displayName: data.displayName,
      password: data.password,
    });
    userId = uuidv7();
    db.insert(users)
      .values({
        id: userId,
        email: invitation.email,
        displayName: parsed.displayName,
        passwordHash: await hashPassword(parsed.password),
        createdAt: now,
        updatedAt: now,
      })
      .run();
    sessionId = createSession(db, userId);
  }

  db.transaction((tx) => {
    const alreadyMember = tx
      .select({ id: memberships.id })
      .from(memberships)
      .where(
        and(eq(memberships.familyId, invitation.familyId), eq(memberships.userId, userId))
      )
      .get();

    if (alreadyMember) {
      tx.update(memberships)
        .set({ status: "active", removedAt: null, role: "member" })
        .where(eq(memberships.id, alreadyMember.id))
        .run();
    } else {
      tx.insert(memberships)
        .values({
          id: uuidv7(),
          familyId: invitation.familyId,
          userId,
          role: "member",
          status: "active",
          joinedAt: now,
          removedAt: null,
        })
        .run();
    }

    tx.update(invitations)
      .set({ acceptedAt: now })
      .where(eq(invitations.id, invitation.id))
      .run();
  });

  return { userId, sessionId, familyId: invitation.familyId };
}

export function revokeInvitation(
  db: AppDatabase,
  familyId: string,
  invitationId: string
): void {
  const row = db
    .select()
    .from(invitations)
    .where(and(eq(invitations.id, invitationId), eq(invitations.familyId, familyId)))
    .get();
  if (!row) throw new HttpError(404, "NOT_FOUND");
  if (deriveStatus(row) !== "pending") throw new HttpError(409, "NOT_PENDING");
  db.update(invitations)
    .set({ revokedAt: new Date().toISOString() })
    .where(eq(invitations.id, invitationId))
    .run();
}

export function listInvitations(db: AppDatabase, familyId: string) {
  return db
    .select()
    .from(invitations)
    .where(eq(invitations.familyId, familyId))
    .all()
    .map((row) => ({
      id: row.id,
      email: row.email,
      status: deriveStatus(row),
      expiresAt: row.expiresAt,
      createdAt: row.createdAt,
    }));
}
