import { getLocale, getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { requirePageFamily } from "@/server/page-context";
import { listMembers } from "@/server/services/members";
import { listIncomes } from "@/server/services/income";
import { formatMoney } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { Card, ErrorBanner } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { cancelIncomeAction, createIncomeAction } from "@/app/actions";

export default async function IncomePage({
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
  const memberName = new Map(members.map((member) => [member.id, member.displayName]));
  const sources = listIncomes(getDb(), membership.familyId);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-600">
          {t("income.kicker")}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{t("income.title")}</h1>
        <p className="mt-1 text-sm text-slate-500">{t("income.subtitle")}</p>
      </div>
      <ErrorBanner code={params.error} />

      <Card title={t("income.definitions")}>
        {sources.length === 0 ? (
          <p className="text-sm text-slate-500">{t("income.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3">{t("income.description")}</th>
                  <th className="py-2 pr-3">{t("income.receiver")}</th>
                  <th className="py-2 pr-3">{t("income.frequency")}</th>
                  <th className="py-2 pr-3">{t("income.window")}</th>
                  <th className="py-2 pr-3 text-right">{t("income.amount")}</th>
                  <th className="py-2 pr-3 text-right">{t("income.occurrences")}</th>
                  <th className="py-2 text-right">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {sources.map((source) => (
                  <tr key={source.id} className="border-b border-slate-100">
                    <td className="py-3 pr-3 font-medium text-slate-800">{source.description}</td>
                    <td className="py-3 pr-3">{memberName.get(source.receiverMembershipId) ?? "—"}</td>
                    <td className="py-3 pr-3">
                      {source.kind === "one_time"
                        ? t("income.oneTime")
                        : source.frequency === "weekly"
                          ? t("recurring.weekly")
                          : source.frequency === "monthly"
                            ? t("recurring.monthly")
                            : t("recurring.yearly")}
                    </td>
                    <td className="py-3 pr-3 text-xs text-slate-600">
                      {source.kind === "one_time"
                        ? source.startDate
                        : `${source.startDate} → ${source.endDate}`}
                    </td>
                    <td className="py-3 pr-3 text-right tabular-nums">
                      {formatMoney(source.amountMinor, source.currency, locale)}
                    </td>
                    <td className="py-3 pr-3 text-right">{source.occurrences}</td>
                    <td className="py-3 text-right">
                      {source.canceledAt ? (
                        <span className="text-xs text-slate-500">{t("recurring.canceled")}</span>
                      ) : (
                        <form action={cancelIncomeAction}>
                          <input type="hidden" name="sourceId" value={source.id} />
                          <button
                            className="text-xs font-medium text-rose-600 hover:text-rose-800"
                            type="submit"
                          >
                            {t("recurring.cancelFuture")}
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title={t("income.addTitle")}>
        <form action={createIncomeAction} className="space-y-5">
          <Field label={t("income.description")} hint={t("income.descriptionHint")}>
            <Input name="description" required maxLength={200} placeholder={t("income.example")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("expenseForm.amount", { currency: membership.currency })}>
              <Input name="amount" required inputMode="decimal" placeholder="200.00" />
            </Field>
            <Field label={t("income.kind")} hint={t("income.kindHint")}>
              <Select name="kind" defaultValue="recurring">
                <option value="recurring">{t("income.recurring")}</option>
                <option value="one_time">{t("income.oneTime")}</option>
              </Select>
            </Field>
            <Field label={t("income.start")} hint={t("income.startHint")}>
              <Input type="date" name="startDate" required defaultValue={todayISO()} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("income.receiver")} hint={t("income.receiverHint")}>
              <Select name="receiverMembershipId" required>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.displayName}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("income.frequency")} hint={t("income.frequencyHint")}>
              <Select name="frequency" defaultValue="monthly">
                <option value="weekly">{t("recurring.weekly")}</option>
                <option value="monthly">{t("recurring.monthly")}</option>
                <option value="yearly">{t("recurring.yearly")}</option>
              </Select>
            </Field>
            <Field label={t("income.end")} hint={t("income.endHint")}>
              <Input type="date" name="endDate" />
            </Field>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-700">
              {t("income.beneficiaries")}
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
          <Field label={t("recurring.split")} hint={t("expenseForm.splitHint")}>
            <Select name="splitMode" defaultValue="equal">
              <option value="equal">{t("expenseForm.equal")}</option>
              <option value="amounts">{t("expenseForm.amounts")}</option>
              <option value="percentages">{t("expenseForm.percentages")}</option>
            </Select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            {members.map((member) => (
              <Field key={member.id} label={t("expenseForm.valueLabel", { name: member.displayName })}>
                <Input name={`value_${member.id}`} inputMode="decimal" />
              </Field>
            ))}
          </div>
          <Button>{t("income.create")}</Button>
        </form>
      </Card>
    </div>
  );
}
