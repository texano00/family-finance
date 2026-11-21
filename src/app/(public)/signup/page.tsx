import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Card, ErrorBanner } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { signupAction } from "@/app/actions";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const t = await getTranslations();
  return (
    <Card title={t("auth.signupTitle")}>
      <ErrorBanner code={params.error} />
      <form action={signupAction} className="space-y-4">
        <Field label={t("auth.displayName")}>
          <Input name="displayName" required maxLength={80} autoComplete="name" />
        </Field>
        <Field label={t("auth.email")}>
          <Input type="email" name="email" required autoComplete="email" />
        </Field>
        <Field label={t("auth.password")} hint={t("auth.passwordHint")}>
          <Input
            type="password"
            name="password"
            required
            minLength={10}
            autoComplete="new-password"
          />
        </Field>
        <Button>{t("auth.createAccount")}</Button>
      </form>
      <p className="mt-4 text-sm text-slate-600">
        {t("auth.alreadyRegistered")}{" "}
        <Link className="underline" href="/login">
          {t("auth.signIn")}
        </Link>
      </p>
    </Card>
  );
}
