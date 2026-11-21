import { NextResponse } from "next/server";
import { getSqlite } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { requireFamily } from "@/server/auth/guards";

export async function GET() {
  return handleRoute(async () => {
    await requireFamily();
    const buffer = getSqlite().serialize();
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "content-type": "application/vnd.sqlite3",
        "content-disposition": `attachment; filename="personal-finance-${stamp}.sqlite"`,
        "cache-control": "no-store",
      },
    });
  });
}
