import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { handleRoute } from "@/server/http/errors";
import { requireFamily } from "@/server/auth/guards";

function escapeCsv(value: string | number | null): string {
  const text = value === null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export async function GET() {
  return handleRoute(async () => {
    const context = await requireFamily();
    const expenseRows = getDb().all(sql`
      SELECT e.expense_date AS date, e.kind AS kind, e.description AS description,
             e.amount_minor AS amountMinor, e.currency AS currency,
             payer.display_name AS payer, member.display_name AS participant,
             s.share_minor AS shareMinor
      FROM expense_shares s
      JOIN expenses e ON e.id = s.expense_id
      JOIN memberships pm ON pm.id = e.payer_membership_id
      JOIN users payer ON payer.id = pm.user_id
      JOIN memberships m ON m.id = s.membership_id
      JOIN users member ON member.id = m.user_id
      WHERE e.family_id = ${context.membership.familyId}
      ORDER BY e.expense_date, e.created_at
    `) as unknown as Record<string, string | number>[];

    const incomeRows = getDb().all(sql`
      SELECT o.occurrence_date AS date, 'income' AS kind, o.description AS description,
             o.amount_minor AS amountMinor, o.currency AS currency,
             receiver.display_name AS payer, member.display_name AS participant,
             s.share_minor AS shareMinor
      FROM income_shares s
      JOIN income_occurrences o ON o.id = s.occurrence_id
      JOIN memberships rm ON rm.id = o.receiver_membership_id
      JOIN users receiver ON receiver.id = rm.user_id
      JOIN memberships m ON m.id = s.membership_id
      JOIN users member ON member.id = m.user_id
      WHERE o.family_id = ${context.membership.familyId}
      ORDER BY o.occurrence_date, o.created_at
    `) as unknown as Record<string, string | number>[];

    const rows = [...expenseRows, ...incomeRows].sort((left, right) =>
      String(left.date).localeCompare(String(right.date))
    );

    const header = "date,kind,description,amount,currency,payer,participant,share";
    const lines = rows.map((row) =>
      [
        row.date,
        row.kind,
        row.description,
        row.amountMinor,
        row.currency,
        row.payer,
        row.participant,
        row.shareMinor,
      ]
        .map(escapeCsv)
        .join(",")
    );

    return new NextResponse([header, ...lines].join("\n"), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="transactions.csv"',
        "cache-control": "no-store",
      },
    });
  });
}
