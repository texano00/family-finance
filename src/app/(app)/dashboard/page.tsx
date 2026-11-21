import { getLocale, getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { requirePageFamily } from "@/server/page-context";
import { getDashboard } from "@/server/services/dashboard";
import { minorUnitExponent } from "@/lib/currencies";
import { formatMoney } from "@/lib/money";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BalanceCharts } from "@/components/charts/BalanceCharts";

const KINDS = ["one_time", "recurring", "mortgage_installment"];

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; kinds?: string }>;
}) {
  const { membership } = await requirePageFamily();
  const t = await getTranslations();
  const locale = await getLocale();
  const params = await searchParams;
  const kinds = params.kinds ? params.kinds.split(",").filter(Boolean) : undefined;
  const data = getDashboard(getDb(), membership.familyId, membership.currency, {
    from: params.from,
    to: params.to,
    kinds: kinds && kinds.length > 0 ? kinds : undefined,
  });

  const total = data.byKind.reduce((sum, row) => sum + row.amountMinor, 0);
  const creditors = data.members.filter((member) => member.netMinor > 0);
  const debtors = data.members.filter((member) => member.netMinor < 0);
  const money = (amount: number) => formatMoney(amount, membership.currency, locale);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("dashboard.title")}</h1>
        <form className="flex flex-wrap items-end gap-2 text-sm" method="get">
          <label className="space-y-1">
            <span className="block text-xs text-slate-500">{t("dashboard.from")}</span>
            <input
              type="date"
              name="from"
              defaultValue={params.from ?? ""}
              className="rounded border border-slate-300 px-2 py-1"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-xs text-slate-500">{t("dashboard.to")}</span>
            <input
              type="date"
              name="to"
              defaultValue={params.to ?? ""}
              className="rounded border border-slate-300 px-2 py-1"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-xs text-slate-500">{t("dashboard.kinds")}</span>
            <select
              name="kinds"
              defaultValue={params.kinds ?? ""}
              className="rounded border border-slate-300 px-2 py-1"
            >
              <option value="">{t("dashboard.all")}</option>
              <option value="one_time">{t("dashboard.oneTime")}</option>
              <option value="recurring">{t("dashboard.recurringShort")}</option>
              <option value="mortgage_installment">{t("dashboard.mortgageShort")}</option>
              <option value={KINDS.join(",")}>{t("dashboard.all")}</option>
            </select>
          </label>
          <button className="rounded bg-slate-900 px-3 py-1.5 text-white" type="submit">
            {t("common.apply")}
          </button>
        </form>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card title={t("dashboard.familyTotal")}>
          <p className="text-2xl font-semibold">{money(total)}</p>
        </Card>
        <Card title={t("dashboard.largestCreditor")}>
          <p className="text-lg">
            {creditors.length > 0
              ? `${creditors.reduce((best, member) => (member.netMinor > best.netMinor ? member : best)).displayName} ${money(
                  Math.max(...creditors.map((member) => member.netMinor))
                )}`
              : t("dashboard.none")}
          </p>
        </Card>
        <Card title={t("dashboard.largestDebtor")}>
          <p className="text-lg">
            {debtors.length > 0
              ? `${debtors.reduce((worst, member) => (member.netMinor < worst.netMinor ? member : worst)).displayName} ${money(
                  Math.min(...debtors.map((member) => member.netMinor))
                )}`
              : t("dashboard.none")}
          </p>
        </Card>
      </div>

      <Card title={t("dashboard.expenseDistribution")}>
        {data.members.length === 0 ? (
          <div className="space-y-3 text-sm text-slate-600">
            <p>{t("dashboard.noExpenses")}</p>
            <Button href="/expenses/new" variant="secondary">
              {t("dashboard.addExpense")}
            </Button>
          </div>
        ) : (
          <BalanceCharts
            members={data.members}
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
