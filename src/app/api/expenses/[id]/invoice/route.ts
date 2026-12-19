import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute, HttpError } from "@/server/http/errors";
import { requireFamily } from "@/server/auth/guards";
import { getCoopalleanzaReceiptForExpense } from "@/server/services/coopalleanza";
import { getEniplenitudeBillForExpense } from "@/server/services/eniplenitude";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleRoute(async () => {
    const context = await requireFamily();
    const { id } = await params;
    const eniBill = getEniplenitudeBillForExpense(getDb(), context.membership.familyId, id);
    const coopReceipt = eniBill
      ? null
      : getCoopalleanzaReceiptForExpense(getDb(), context.membership.familyId, id);
    const pdfBytes = eniBill?.pdfBytes ?? coopReceipt?.pdfBytes ?? null;
    const filename = (
      eniBill?.pdfFilename ??
      coopReceipt?.pdfFilename ??
      (eniBill ? `fattura-${eniBill.billNumber}.pdf` : `scontrino-${id}.pdf`)
    ).replace(/"/g, "");
    if (!eniBill && !coopReceipt) throw new HttpError(404, "NOT_FOUND");
    if (!pdfBytes) throw new HttpError(404, "PDF_NOT_AVAILABLE");
    return new NextResponse(new Uint8Array(pdfBytes), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${filename}"`,
        "cache-control": "private, max-age=3600",
      },
    });
  });
}
