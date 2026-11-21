import { redirect } from "next/navigation";
import { getAuthContext } from "@/server/auth/session";

export default async function HomePage() {
  const context = await getAuthContext();
  if (!context) redirect("/login");
  if (!context.membership) redirect("/onboarding");
  redirect("/dashboard");
}
