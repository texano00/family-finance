import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { requirePageFamily } from "@/server/page-context";
import { getMortgageSchedule } from "@/server/services/mortgages";
import { formatMoney } from "@/lib/money";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { deleteMortgageAction } from "@/app/actions";

export default async function MortgageDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { membership } = await requirePageFamily();
  const t = await getTranslations();
  const locale = await getLocale();
  const { id } = await params;
  const data = getMortgageSchedule(getDb(), membership.familyId, id);
  const firstRows = data.installments.slice(0, 120);
  const money = (amount: number) => formatMoney(amount, membership.currency, locale);
  const plan =
    data.mortgage.amortizationPlan === "french" ? t("mortgage.french") : t("mortgage.italian");
  const interestShare = `${(data.mortgage.interestShareBp / 100).toLocaleString(locale, {
    maximumFractionDigits: 2,
  })}%`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link className="text-xs font-medium text-slate-500 hover:text-slate-800" href="/mortgage">
            ← {t("mortgageDetail.back")}
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">{data.mortgage.description}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button href={`/mortgage/${id}/edit`} variant="secondary">
            {t("common.edit")}
          </Button>
          <form action={deleteMortgageAction}>
            <input type="hidden" name="mortgageId" value={id} />
            <ConfirmButton
              message={t("mortgage.deleteConfirm")}
              className="inline-flex items-center justify-center rounded-xl bg-rose-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-500"
            >
              {t("common.delete")}
            </ConfirmButton>
          </form>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card title={t("mortgageDetail.principal")}>
          <p className="text-xl font-semibold tabular-nums">{money(data.totals.principalMinor)}</p>
        </Card>
        <Card title={t("mortgageDetail.remainingPrincipal")}>
          <p className="text-xl font-semibold tabular-nums">
            {money(data.mortgage.remainingPrincipalMinor)}
          </p>
        </Card>
        <Card title={t("mortgageDetail.familyShared")}>
          <p className="text-xl font-semibold tabular-nums">
            {money(data.totals.familySharedMinor)}
          </p>
        </Card>
        <Card title={t("mortgageDetail.payerOutlay")}>
          <p className="text-xl font-semibold tabular-nums">
            {money(data.totals.payerOutlayMinor)}
          </p>
        </Card>
      </div>

      <Card title={t("mortgageDetail.installments")}>
        <p className="mb-1 text-xs text-slate-500">
          {t("mortgageDetail.meta", {
            count: data.installments.length,
            plan,
            basis: t("mortgageDetail.interestShareValue", { value: interestShare }),
            rate: (data.mortgage.taegBp / 100).toFixed(2),
          })}
          {data.installments.length > firstRows.length
            ? t("mortgageDetail.showingFirst", { count: firstRows.length })
            : ""}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-3">{t("mortgageDetail.index")}</th>
                <th className="py-2 pr-3">{t("mortgageDetail.due")}</th>
                <th className="py-2 pr-3 text-right">{t("mortgageDetail.principal")}</th>
                <th className="py-2 pr-3 text-right">{t("mortgageDetail.interest")}</th>
                <th className="py-2 pr-3 text-right">{t("mortgageDetail.total")}</th>
                <th className="py-2">{t("mortgageDetail.shares")}</th>
              </tr>
            </thead>
            <tbody>
              {firstRows.map((row) => (
                <tr key={row.index} className="border-b border-slate-100">
                  <td className="py-2 pr-3 text-slate-500">{row.index}</td>
                  <td className="py-2 pr-3">{row.dueDate}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {money(row.principalMinor)}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">{money(row.interestMinor)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{money(row.totalMinor)}</td>
                  <td className="py-2 text-xs text-slate-600">
                    {row.shares
                      .map((share) => `${share.displayName} ${money(share.shareMinor)}`)
                      .join(" · ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
