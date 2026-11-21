import { redirect } from "next/navigation";
import { getAuthContext } from "@/server/auth/session";

export async function requirePageFamily() {
  const context = await getAuthContext();
  if (!context) redirect("/login");
  if (!context.membership) redirect("/onboarding");
  return { user: context.user, membership: context.membership };
}
