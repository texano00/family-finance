import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute, HttpError } from "@/server/http/errors";
import { requireFamily } from "@/server/auth/guards";
import { getEniplenitudeBillForExpense } from "@/server/services/eniplenitude";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleRoute(async () => {
    const context = await requireFamily();
    const { id } = await params;
    const bill = getEniplenitudeBillForExpense(getDb(), context.membership.familyId, id);
    if (!bill) throw new HttpError(404, "NOT_FOUND");
    if (!bill.pdfBytes) throw new HttpError(404, "PDF_NOT_AVAILABLE");
    const filename = (bill.pdfFilename ?? `fattura-${bill.billNumber}.pdf`).replace(/"/g, "");
    return new NextResponse(new Uint8Array(bill.pdfBytes), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${filename}"`,
        "cache-control": "private, max-age=3600",
      },
    });
  });
}
