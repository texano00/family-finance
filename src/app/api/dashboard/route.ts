import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { requireFamily } from "@/server/auth/guards";
import { getDashboard } from "@/server/services/dashboard";

export async function GET(request: Request) {
  return handleRoute(async () => {
    const context = await requireFamily();
    const url = new URL(request.url);
    const kindsParam = url.searchParams.get("kinds");
    const result = getDashboard(getDb(), context.membership.familyId, context.membership.currency, {
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      kinds: kindsParam ? kindsParam.split(",").filter(Boolean) : undefined,
    });
    return NextResponse.json(result);
  });
}
