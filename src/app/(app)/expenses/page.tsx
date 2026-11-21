import { getLocale, getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { requirePageFamily } from "@/server/page-context";
import { listExpenses } from "@/server/services/expenses";
import { formatMoney } from "@/lib/money";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; kind?: string; page?: string }>;
}) {
  const { membership } = await requirePageFamily();
  const t = await getTranslations();
  const locale = await getLocale();
  const params = await searchParams;
  const page = Number(params.page ?? 1);
  const result = listExpenses(getDb(), membership.familyId, {
    from: params.from,
    to: params.to,
    kind: params.kind,
    page,
    size: 50,
  });
  const kindLabel = (kind: string) =>
    kind === "one_time"
      ? t("expenses.oneTime")
      : kind === "recurring"
        ? t("expenses.recurring")
        : t("expenses.mortgage");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("expenses.title")}</h1>
        <Button href="/expenses/new">{t("expenses.add")}</Button>
      </div>

      <form className="flex flex-wrap items-end gap-2 text-sm" method="get">
        <label className="space-y-1">
          <span className="block text-xs text-slate-500">{t("expenses.from")}</span>
          <input
            type="date"
            name="from"
            defaultValue={params.from ?? ""}
            className="rounded border border-slate-300 px-2 py-1"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-xs text-slate-500">{t("expenses.to")}</span>
          <input
            type="date"
            name="to"
            defaultValue={params.to ?? ""}
            className="rounded border border-slate-300 px-2 py-1"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-xs text-slate-500">{t("expenses.kind")}</span>
          <select
            name="kind"
            defaultValue={params.kind ?? ""}
            className="rounded border border-slate-300 px-2 py-1"
          >
            <option value="">{t("expenses.allKinds")}</option>
            <option value="one_time">{t("expenses.oneTime")}</option>
            <option value="recurring">{t("expenses.recurring")}</option>
            <option value="mortgage_installment">{t("expenses.mortgage")}</option>
          </select>
        </label>
        <button className="rounded bg-slate-900 px-3 py-1.5 text-white" type="submit">
          {t("expenses.filter")}
        </button>
      </form>

      <Card>
        {result.expenses.length === 0 ? (
          <p className="text-sm text-slate-600">{t("expenses.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-600">
                  <th className="py-2">{t("expenses.date")}</th>
                  <th className="py-2">{t("expenses.description")}</th>
                  <th className="py-2">{t("expenses.kind")}</th>
                  <th className="py-2">{t("expenses.payer")}</th>
                  <th className="py-2 text-right">{t("expenses.amount")}</th>
                  <th className="py-2 text-right">{t("expenses.shares")}</th>
                </tr>
              </thead>
              <tbody>
                {result.expenses.map((expense) => (
                  <tr key={expense.id} className="border-b border-slate-100">
                    <td className="py-2">{expense.expenseDate}</td>
                    <td className="py-2">{expense.description}</td>
                    <td className="py-2">{kindLabel(expense.kind)}</td>
                    <td className="py-2">{expense.payerName}</td>
                    <td className="py-2 text-right">
                      {formatMoney(expense.amountMinor, expense.currency, locale)}
                    </td>
                    <td className="py-2 text-right text-xs text-slate-600">
                      {expense.shares
                        .map(
                          (share) =>
                            `${share.displayName} ${formatMoney(share.shareMinor, expense.currency, locale)}`
                        )
                        .join(" · ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-4 text-xs text-slate-500">
          {t("expenses.count", { count: result.total })} · {t("expenses.page", { page })}
        </p>
      </Card>
    </div>
  );
}
