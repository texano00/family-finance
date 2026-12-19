import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { requirePageFamily } from "@/server/page-context";
import { listExpenses } from "@/server/services/expenses";
import { formatMoney } from "@/lib/money";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { deleteExpenseAction } from "@/app/actions";

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    kind?: string;
    scope?: string;
    page?: string;
  }>;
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
    manualOnly: params.scope === "manual",
    page,
    size: 50,
  });
  const kindLabel = (kind: string) =>
    kind === "one_time"
      ? t("expenses.oneTime")
      : kind === "recurring"
        ? t("expenses.recurring")
        : kind === "income"
          ? t("expenses.income")
          : t("expenses.mortgage");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
            {t("expenses.kicker")}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">{t("expenses.title")}</h1>
        </div>
        <Button href="/expenses/new">{t("expenses.add")}</Button>
      </div>

      <form className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 text-sm shadow-sm" method="get">
        <label className="space-y-1">
          <span className="block text-xs font-medium text-slate-500">{t("expenses.from")}</span>
          <input
            type="date"
            name="from"
            defaultValue={params.from ?? ""}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-medium text-slate-500">{t("expenses.to")}</span>
          <input
            type="date"
            name="to"
            defaultValue={params.to ?? ""}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-medium text-slate-500">{t("expenses.scope")}</span>
          <select
            name="scope"
            defaultValue={params.scope ?? ""}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
          >
            <option value="">{t("expenses.scopeAll")}</option>
            <option value="manual">{t("expenses.scopeManual")}</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-medium text-slate-500">{t("expenses.kind")}</span>
          <select
            name="kind"
            defaultValue={params.kind ?? ""}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
          >
            <option value="">{t("expenses.allKinds")}</option>
            <option value="one_time">{t("expenses.oneTime")}</option>
            <option value="recurring">{t("expenses.recurring")}</option>
            <option value="mortgage_installment">{t("expenses.mortgage")}</option>
            <option value="income">{t("expenses.income")}</option>
          </select>
        </label>
        <button
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
          type="submit"
        >
          {t("expenses.filter")}
        </button>
      </form>

      <Card>
        {result.expenses.length === 0 ? (
          <p className="text-sm text-slate-500">{t("expenses.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3">{t("expenses.date")}</th>
                  <th className="py-2 pr-3">{t("expenses.description")}</th>
                  <th className="py-2 pr-3">{t("expenses.kind")}</th>
                  <th className="py-2 pr-3">{t("expenses.payer")}</th>
                  <th className="py-2 pr-3 text-right">{t("expenses.amount")}</th>
                  <th className="py-2 pr-3 text-right">{t("expenses.shares")}</th>
                  <th className="py-2 text-right">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {result.expenses.map((expense) => (
                  <tr key={expense.id} className="border-b border-slate-100 align-top">
                    <td className="py-3 pr-3 text-slate-600">{expense.expenseDate}</td>
                    <td className="py-3 pr-3 font-medium text-slate-800">{expense.description}</td>
                    <td className="py-3 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          expense.kind === "income"
                            ? "bg-emerald-50 text-emerald-700"
                            : expense.kind === "one_time"
                              ? "bg-indigo-50 text-indigo-700"
                              : expense.kind === "recurring"
                                ? "bg-sky-50 text-sky-700"
                                : "bg-violet-50 text-violet-700"
                        }`}
                      >
                        {kindLabel(expense.kind)}
                      </span>
                      {expense.source === "enipenitude" || expense.source === "coopalleanza" ? (
                        <span className="ml-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-700">
                          {expense.source === "enipenitude"
                            ? t("expenses.enipenitudeBadge")
                            : t("expenses.coopBadge")}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-3 pr-3">{expense.payerName}</td>
                    <td
                      className={`py-3 pr-3 text-right tabular-nums ${
                        expense.kind === "income" ? "font-medium text-emerald-600" : ""
                      }`}
                    >
                      {expense.kind === "income" ? "+ " : ""}
                      {formatMoney(expense.amountMinor, expense.currency, locale)}
                    </td>
                    <td className="py-3 pr-3 text-right text-xs text-slate-600">
                      {expense.shares
                        .map(
                          (share) =>
                            `${share.displayName} ${formatMoney(share.shareMinor, expense.currency, locale)}`
                        )
                        .join(" · ")}
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap items-center justify-end gap-3 text-xs">
                        {expense.kind === "one_time" && expense.source === "manual" ? (
                          <>
                            <Link
                              className="font-medium text-indigo-700 hover:text-indigo-900"
                              href={`/expenses/${expense.id}`}
                            >
                              {t("common.edit")}
                            </Link>
                            <form action={deleteExpenseAction}>
                              <input type="hidden" name="expenseId" value={expense.id} />
                              <ConfirmButton
                                message={t("expenses.deleteConfirm")}
                                className="text-rose-600 hover:text-rose-800"
                              >
                                {t("common.delete")}
                              </ConfirmButton>
                            </form>
                          </>
                        ) : expense.source === "enipenitude" || expense.source === "coopalleanza" ? (
                          <a
                            className="font-medium text-amber-700 hover:text-amber-900"
                            href={`/api/expenses/${expense.id}/invoice`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {t("expenses.viewPdf")}
                          </a>
                        ) : expense.kind === "income" ? (
                          <Link
                            className="text-slate-500 hover:text-slate-800"
                            href="/income"
                          >
                            {t("expenses.managedByIncome")}
                          </Link>
                        ) : expense.kind === "mortgage_installment" && expense.mortgageId ? (
                          <Link
                            className="text-slate-500 hover:text-slate-800"
                            href={`/mortgage/${expense.mortgageId}`}
                          >
                            {t("expenses.managedByMortgage")}
                          </Link>
                        ) : (
                          <Link
                            className="text-slate-500 hover:text-slate-800"
                            href="/recurring"
                          >
                            {t("expenses.managedByRecurring")}
                          </Link>
                        )}
                      </div>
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
