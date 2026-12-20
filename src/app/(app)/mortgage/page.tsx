import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { requirePageFamily } from "@/server/page-context";
import { listMembers } from "@/server/services/members";
import { listMortgages } from "@/server/services/mortgages";
import { formatMoney } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { Card, ErrorBanner } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input, Select } from "@/components/ui/field";
import {
  cancelMortgageAction,
  createMortgageAction,
  deleteMortgageAction,
} from "@/app/actions";

export default async function MortgagePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { membership } = await requirePageFamily();
  const t = await getTranslations();
  const locale = await getLocale();
  const params = await searchParams;
  const members = listMembers(getDb(), membership.familyId).filter(
    (member) => member.status === "active"
  );
  const mortgages = listMortgages(getDb(), membership.familyId);
  const money = (amount: number) => formatMoney(amount, membership.currency, locale);
  const percent = (bp: number) =>
    `${(bp / 100).toLocaleString(locale, { maximumFractionDigits: 2 })}%`;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
          {t("mortgage.kicker")}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{t("mortgage.title")}</h1>
      </div>
      <ErrorBanner code={params.error} />

      <Card title={t("mortgage.existing")}>
        {mortgages.length === 0 ? (
          <p className="text-sm text-slate-500">{t("mortgage.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3">{t("mortgage.description")}</th>
                  <th className="py-2 pr-3">{t("mortgage.plan")}</th>
                  <th className="py-2 pr-3">{t("mortgage.interestShareShort")}</th>
                  <th className="py-2 pr-3 text-right">{t("mortgage.principal")}</th>
                  <th className="py-2 pr-3 text-right">{t("mortgage.remaining")}</th>
                  <th className="py-2 pr-3 text-right">{t("mortgage.sharedOutlay")}</th>
                  <th className="py-2 text-right">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {mortgages.map((mortgage) => (
                  <tr key={mortgage.mortgageId} className="border-b border-slate-100 align-top">
                    <td className="py-3 pr-3">
                      <Link
                        className="font-medium text-indigo-700 hover:text-indigo-900"
                        href={`/mortgage/${mortgage.mortgageId}`}
                      >
                        {mortgage.description}
                      </Link>
                    </td>
                    <td className="py-3 pr-3 text-slate-600">
                      {mortgage.amortizationPlan === "french"
                        ? t("mortgage.french")
                        : t("mortgage.italian")}
                    </td>
                    <td className="py-3 pr-3">
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                        {percent(mortgage.interestShareBp)}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-right tabular-nums">
                      {money(mortgage.principalMinor)}
                    </td>
                    <td className="py-3 pr-3 text-right tabular-nums">
                      {money(mortgage.remainingPrincipalMinor)}
                    </td>
                    <td className="py-3 pr-3 text-right text-xs tabular-nums text-slate-500">
                      {money(mortgage.familySharedMinor)} / {money(mortgage.payerOutlayMinor)}
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap items-center justify-end gap-3 text-xs">
                        <Link
                          className="font-medium text-slate-600 hover:text-slate-900"
                          href={`/mortgage/${mortgage.mortgageId}/edit`}
                        >
                          {t("common.edit")}
                        </Link>
                        {mortgage.canceledAt ? (
                          <span className="text-slate-400">{t("mortgage.canceled")}</span>
                        ) : (
                          <form action={cancelMortgageAction}>
                            <input type="hidden" name="mortgageId" value={mortgage.mortgageId} />
                            <button className="text-slate-600 hover:text-slate-900" type="submit">
                              {t("mortgage.cancelFuture")}
                            </button>
                          </form>
                        )}
                        <form action={deleteMortgageAction}>
                          <input type="hidden" name="mortgageId" value={mortgage.mortgageId} />
                          <ConfirmButton
                            message={t("mortgage.deleteConfirm")}
                            className="text-rose-600 hover:text-rose-800"
                          >
                            {t("common.delete")}
                          </ConfirmButton>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title={t("mortgage.addTitle")}>
        <form action={createMortgageAction} className="space-y-5">
          <Field label={t("mortgage.description")}>
            <Input name="description" defaultValue="Mortgage" maxLength={200} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`${t("mortgage.principal")} (${membership.currency})`}>
              <Input name="principal" required inputMode="decimal" placeholder="100000.00" />
            </Field>
            <Field label={t("mortgage.taeg")} hint={t("mortgage.taegHint")}>
              <Input name="taeg" required inputMode="decimal" defaultValue="3.45" />
            </Field>
            <Field label={t("mortgage.term")}>
              <Input name="termMonths" type="number" min={1} max={600} required defaultValue={240} />
            </Field>
            <Field label={t("mortgage.firstInstallment")}>
              <Input type="date" name="firstDueDate" required defaultValue={todayISO()} />
            </Field>
            <Field label={t("mortgage.amortizationPlan")}>
              <Select name="amortizationPlan" defaultValue="french">
                <option value="french">{t("mortgage.french")}</option>
                <option value="italian">{t("mortgage.italian")}</option>
              </Select>
            </Field>
            <Field label={t("mortgage.interestShare")} hint={t("mortgage.interestShareHint")}>
              <Input
                name="interestSharePercent"
                type="number"
                min={0}
                max={100}
                step="0.01"
                required
                defaultValue={0}
              />
            </Field>
          </div>
          <Field label={t("mortgage.payer")}>
            <Select name="payerMembershipId" required>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.displayName}
                </option>
              ))}
            </Select>
          </Field>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-700">
              {t("mortgage.participants")}
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {members.map((member) => (
                <label
                  key={member.id}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm"
                >
                  <input type="checkbox" name="participants" value={member.id} defaultChecked />
                  {member.displayName}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            {t("mortgage.example")}
          </p>
          <Button>{t("mortgage.create")}</Button>
        </form>
      </Card>
    </div>
  );
}
