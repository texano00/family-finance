import { cookies } from "next/headers";
import { getDb } from "@/server/db/client";
import {
  findActiveMembership,
  findSessionUser,
  type MembershipContext,
  type SessionUser,
} from "./session-store";

export const SESSION_COOKIE = "sid";

function useSecureCookies(): boolean {
  return (process.env.APP_URL ?? "").startsWith("https://");
}

export interface AuthContext {
  user: SessionUser;
  membership: MembershipContext | null;
}

export async function setSessionCookie(sessionId: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: useSecureCookies(),
    path: "/",
    maxAge: 30 * 86_400,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: useSecureCookies(),
    path: "/",
    maxAge: 0,
  });
}

export async function getAuthContext(): Promise<AuthContext | null> {
  const store = await cookies();
  const sessionId = store.get(SESSION_COOKIE)?.value;
  if (!sessionId) return null;
  const db = getDb();
  const user = findSessionUser(db, sessionId);
  if (!user) return null;
  return { user, membership: findActiveMembership(db, user.userId) };
}
