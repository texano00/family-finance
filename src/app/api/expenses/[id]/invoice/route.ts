import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { handleRoute, HttpError } from "@/server/http/errors";
import { requireFamily } from "@/server/auth/guards";
import { getCoopalleanzaReceiptForExpense } from "@/server/services/coopalleanza";
import { getEniplenitudeBillForExpense } from "@/server/services/eniplenitude";
import { getUnipolmoveInvoiceForExpense } from "@/server/services/unipolmove";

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
    const unipolInvoice =
      eniBill || coopReceipt
        ? null
        : getUnipolmoveInvoiceForExpense(getDb(), context.membership.familyId, id);
    const pdfBytes =
      eniBill?.pdfBytes ?? coopReceipt?.pdfBytes ?? unipolInvoice?.pdfBytes ?? null;
    const fallbackName = eniBill
      ? `fattura-${eniBill.billNumber}.pdf`
      : coopReceipt
        ? `scontrino-${coopReceipt.receiptId}.pdf`
        : `pedaggio-${unipolInvoice?.invoiceNumber ?? id}.pdf`;
    const filename = (
      eniBill?.pdfFilename ??
      coopReceipt?.pdfFilename ??
      unipolInvoice?.pdfFilename ??
      fallbackName
    ).replace(/"/g, "");
    if (!eniBill && !coopReceipt && !unipolInvoice) throw new HttpError(404, "NOT_FOUND");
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
