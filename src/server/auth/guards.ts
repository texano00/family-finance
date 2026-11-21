import { HttpError } from "@/server/http/errors";
import { getAuthContext, type AuthContext } from "./session";

export interface FamilyContext extends AuthContext {
  membership: NonNullable<AuthContext["membership"]>;
}

export async function requireSession(): Promise<AuthContext> {
  const context = await getAuthContext();
  if (!context) throw new HttpError(401, "UNAUTHENTICATED");
  return context;
}

export async function requireFamily(): Promise<FamilyContext> {
  const context = await requireSession();
  if (!context.membership) throw new HttpError(403, "NO_FAMILY");
  return context as FamilyContext;
}

export async function requireAdmin(): Promise<FamilyContext> {
  const context = await requireFamily();
  if (context.membership.role !== "admin") throw new HttpError(403, "ADMIN_ONLY");
  return context;
}
