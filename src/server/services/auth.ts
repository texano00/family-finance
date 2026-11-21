import { z } from "zod";
import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/server/db/client";
import { memberships, users } from "@/server/db/schema";
import { uuidv7 } from "@/server/db/ids";
import { HttpError } from "@/server/http/errors";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { createSession, deleteSession } from "@/server/auth/session-store";

export const signupSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  displayName: z.string().trim().min(1).max(80),
  password: z.string().min(10).max(200),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

export interface AuthResult {
  userId: string;
  sessionId: string;
}

export async function signup(db: AppDatabase, input: unknown): Promise<AuthResult> {
  const data = signupSchema.parse(input);
  const existing = db.select({ id: users.id }).from(users).where(eq(users.email, data.email)).get();
  if (existing) throw new HttpError(409, "EMAIL_TAKEN");

  const now = new Date().toISOString();
  const userId = uuidv7();
  db.insert(users)
    .values({
      id: userId,
      email: data.email,
      displayName: data.displayName,
      passwordHash: await hashPassword(data.password),
      createdAt: now,
      updatedAt: now,
    })
    .run();

  return { userId, sessionId: createSession(db, userId) };
}

export async function login(db: AppDatabase, input: unknown): Promise<AuthResult> {
  const data = loginSchema.parse(input);
  const user = db.select().from(users).where(eq(users.email, data.email)).get();
  if (!user) throw new HttpError(401, "INVALID_CREDENTIALS");
  const valid = await verifyPassword(user.passwordHash, data.password);
  if (!valid) throw new HttpError(401, "INVALID_CREDENTIALS");
  return { userId: user.id, sessionId: createSession(db, user.id) };
}

export function logout(db: AppDatabase, sessionId: string): void {
  deleteSession(db, sessionId);
}

export function findUserByEmail(db: AppDatabase, email: string) {
  return db
    .select()
    .from(users)
    .where(eq(users.email, email.trim().toLowerCase()))
    .get();
}

export function userHasActiveMembership(db: AppDatabase, userId: string): boolean {
  const row = db
    .select({ id: memberships.id })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), eq(memberships.status, "active")))
    .get();
  return Boolean(row);
}
