import { getTranslations } from "next-intl/server";
import { COMMON_CURRENCIES } from "@/lib/currencies";
import { getAuthContext } from "@/server/auth/session";
import { redirect } from "next/navigation";
import { Card, ErrorBanner } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { createFamilyAction } from "@/app/actions";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const context = await getAuthContext();
  if (!context) redirect("/login");
  if (context.membership) redirect("/dashboard");
  const params = await searchParams;
  const t = await getTranslations();

  return (
    <div className="mx-auto max-w-md py-10">
      <Card title={t("onboarding.title")}>
        <ErrorBanner code={params.error} />
        <form action={createFamilyAction} className="space-y-4">
          <Field label={t("onboarding.familyName")}>
            <Input name="name" required maxLength={80} placeholder="Rossi" />
          </Field>
          <Field label={t("onboarding.currency")} hint={t("onboarding.currencyHint")}>
            <Select name="currency" defaultValue="EUR">
              {COMMON_CURRENCIES.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </Select>
          </Field>
          <p className="text-xs text-slate-500">{t("onboarding.note")}</p>
          <Button>{t("onboarding.create")}</Button>
        </form>
      </Card>
    </div>
  );
}
