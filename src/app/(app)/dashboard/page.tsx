import { getLocale, getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { requirePageFamily } from "@/server/page-context";
import { getDashboard } from "@/server/services/dashboard";
import { minorUnitExponent } from "@/lib/currencies";
import { formatMoney } from "@/lib/money";
import { resolveDateRange } from "@/lib/periods";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BalanceCharts } from "@/components/charts/BalanceCharts";

const KINDS = ["one_time", "recurring", "mortgage_installment", "income"];

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    period?: string;
    kinds?: string;
  }>;
}) {
  const { membership } = await requirePageFamily();
  const t = await getTranslations();
  const locale = await getLocale();
  const params = await searchParams;
  const kinds = params.kinds ? params.kinds.split(",").filter(Boolean) : undefined;
  const range = resolveDateRange(params.period, params.from, params.to);
  const data = getDashboard(getDb(), membership.familyId, membership.currency, {
    from: range.from,
    to: range.to,
    kinds: kinds && kinds.length > 0 ? kinds : undefined,
  });

  const total = data.byKind.reduce((sum, row) => sum + row.amountMinor, 0);
  const creditors = data.members.filter((member) => member.netMinor > 0);
  const debtors = data.members.filter((member) => member.netMinor < 0);
  const money = (amount: number) => formatMoney(amount, membership.currency, locale);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
            {t("dashboard.kicker")}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">{t("dashboard.title")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("dashboard.subtitle")}</p>
        </div>
        <form
          className="grid w-full gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 text-sm shadow-sm sm:w-auto sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end"
          method="get"
        >
          <label className="space-y-1">
            <span className="block text-xs font-medium text-slate-500">{t("period.label")}</span>
            <select
              name="period"
              defaultValue={params.period ?? ""}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-base sm:text-sm"
            >
              <option value="">{t("period.all")}</option>
              <option value="this_month">{t("period.thisMonth")}</option>
              <option value="last_month">{t("period.lastMonth")}</option>
              <option value="last_3_months">{t("period.last3Months")}</option>
              <option value="this_year">{t("period.thisYear")}</option>
              <option value="last_year">{t("period.lastYear")}</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="block text-xs font-medium text-slate-500">{t("dashboard.from")}</span>
            <input
              type="date"
              name="from"
              defaultValue={params.from ?? ""}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-base sm:text-sm"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-xs font-medium text-slate-500">{t("dashboard.to")}</span>
            <input
              type="date"
              name="to"
              defaultValue={params.to ?? ""}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-base sm:text-sm"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-xs font-medium text-slate-500">{t("dashboard.kinds")}</span>
            <select
              name="kinds"
              defaultValue={params.kinds ?? ""}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-base sm:text-sm"
            >
              <option value="">{t("dashboard.all")}</option>
              <option value="one_time">{t("dashboard.oneTime")}</option>
              <option value="recurring">{t("dashboard.recurringShort")}</option>
              <option value="mortgage_installment">{t("dashboard.mortgageShort")}</option>
              <option value="income">{t("dashboard.incomeShort")}</option>
              <option value={KINDS.join(",")}>{t("dashboard.all")}</option>
            </select>
          </label>
          <button
            className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 sm:col-span-2 lg:w-auto lg:col-span-1"
            type="submit"
          >
            {t("common.apply")}
          </button>
        </form>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card title={t("dashboard.familyTotal")}>
          <p className="text-2xl font-semibold tabular-nums">{money(total)}</p>
        </Card>
        <Card title={t("dashboard.largestCreditor")}>
          <p className="text-lg font-medium">
            {creditors.length > 0
              ? `${creditors.reduce((best, member) => (member.netMinor > best.netMinor ? member : best)).displayName} ${money(
                  Math.max(...creditors.map((member) => member.netMinor))
                )}`
              : t("dashboard.none")}
          </p>
        </Card>
        <Card title={t("dashboard.largestDebtor")}>
          <p className="text-lg font-medium">
            {debtors.length > 0
              ? `${debtors.reduce((worst, member) => (member.netMinor < worst.netMinor ? member : worst)).displayName} ${money(
                  Math.min(...debtors.map((member) => member.netMinor))
                )}`
              : t("dashboard.none")}
          </p>
        </Card>
      </div>

      <Card title={t("dashboard.overviewTitle")}>
        {data.trend.months.length === 0 ? (
          <div className="space-y-3 text-sm text-slate-600">
            <p>{t("dashboard.noExpenses")}</p>
            <Button href="/expenses/new" variant="secondary">
              {t("dashboard.addExpense")}
            </Button>
          </div>
        ) : (
          <BalanceCharts
            members={data.members}
            trend={data.trend}
            breakeven={data.breakeven}
            byKind={data.byKind}
            exponent={minorUnitExponent(membership.currency)}
            currency={membership.currency}
          />
        )}
        <p className="mt-4 text-xs text-slate-500">
          {t("dashboard.netSum", { amount: money(data.check.sumNetMinor) })}
        </p>
      </Card>
    </div>
  );
}
