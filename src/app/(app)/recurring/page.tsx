import { getLocale, getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { requirePageFamily } from "@/server/page-context";
import { listMembers } from "@/server/services/members";
import { listRecurring } from "@/server/services/recurring";
import { formatMoney } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { Card, ErrorBanner } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { cancelRecurringAction, createRecurringAction } from "@/app/actions";

export default async function RecurringPage({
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
  const groups = listRecurring(getDb(), membership.familyId);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("recurring.title")}</h1>
      <ErrorBanner code={params.error} />

      <Card title={t("recurring.definitions")}>
        {groups.length === 0 ? (
          <p className="text-sm text-slate-600">{t("recurring.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-600">
                  <th className="py-2">{t("recurring.description")}</th>
                  <th className="py-2">{t("recurring.frequency")}</th>
                  <th className="py-2">{t("recurring.window")}</th>
                  <th className="py-2 text-right">{t("recurring.amount")}</th>
                  <th className="py-2 text-right">{t("recurring.occurrences")}</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => (
                  <tr key={group.id} className="border-b border-slate-100">
                    <td className="py-2">{group.description}</td>
                    <td className="py-2">
                      {group.frequency === "weekly"
                        ? t("recurring.weekly")
                        : group.frequency === "monthly"
                          ? t("recurring.monthly")
                          : t("recurring.yearly")}
                    </td>
                    <td className="py-2 text-xs">
                      {group.startDate} → {group.endDate}
                    </td>
                    <td className="py-2 text-right">
                      {formatMoney(group.amountMinor, group.currency, locale)}
                    </td>
                    <td className="py-2 text-right">{group.occurrences}</td>
                    <td className="py-2 text-right">
                      {group.canceledAt ? (
                        <span className="text-xs text-slate-500">{t("recurring.canceled")}</span>
                      ) : (
                        <form action={cancelRecurringAction}>
                          <input type="hidden" name="groupId" value={group.id} />
                          <button className="text-xs underline" type="submit">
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

      <Card title={t("recurring.addTitle")}>
        <form action={createRecurringAction} className="space-y-4">
          <Field label={t("recurring.description")}>
            <Input name="description" required maxLength={200} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("expenseForm.amount", { currency: membership.currency })}>
              <Input name="amount" required inputMode="decimal" />
            </Field>
            <Field label={t("recurring.start")}>
              <Input type="date" name="startDate" required defaultValue={todayISO()} />
            </Field>
            <Field label={t("recurring.end")} hint={t("recurring.endHint")}>
              <Input type="date" name="endDate" required />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("recurring.payer")}>
              <Select name="payerMembershipId" required>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.displayName}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("recurring.frequency")}>
              <Select name="frequency" defaultValue="monthly">
                <option value="weekly">{t("recurring.weekly")}</option>
                <option value="monthly">{t("recurring.monthly")}</option>
                <option value="yearly">{t("recurring.yearly")}</option>
              </Select>
            </Field>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-700">
              {t("recurring.participants")}
            </legend>
            {members.map((member) => (
              <label key={member.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="participants" value={member.id} defaultChecked />
                {member.displayName}
              </label>
            ))}
          </fieldset>
          <Field label={t("recurring.split")}>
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
          <Button>{t("recurring.create")}</Button>
        </form>
      </Card>
    </div>
  );
}
