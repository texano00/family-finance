import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { requireFamily } from "@/server/auth/guards";
import { getBalances } from "@/server/services/balances";

export async function GET() {
  return handleRoute(async () => {
    const context = await requireFamily();
    const balances = getBalances(
      getDb(),
      context.membership.familyId,
      context.membership.currency
    );
    return NextResponse.json(balances);
  });
}
