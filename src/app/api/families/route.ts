import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { requireSession } from "@/server/auth/guards";
import { createFamily } from "@/server/services/families";

export async function POST(request: Request) {
  return handleRoute(async () => {
    const context = await requireSession();
    const body = await request.json();
    const result = createFamily(getDb(), context.user.userId, body);
    return NextResponse.json(
      { family: { id: result.familyId } },
      { status: 201 }
    );
  });
}

export async function GET() {
  return handleRoute(async () => {
    const context = await requireSession();
    return NextResponse.json({ membership: context.membership });
  });
}
