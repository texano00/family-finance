import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Card, ErrorBanner } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { loginAction } from "@/app/actions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;
  const t = await getTranslations();
  return (
    <Card title={t("auth.signInTitle")}>
      <ErrorBanner code={params.error} />
      <form action={loginAction} className="space-y-4">
        <input type="hidden" name="next" value={params.next ?? "/dashboard"} />
        <Field label={t("auth.email")}>
          <Input type="email" name="email" required autoComplete="email" />
        </Field>
        <Field label={t("auth.password")}>
          <Input type="password" name="password" required autoComplete="current-password" />
        </Field>
        <Button>{t("auth.signInButton")}</Button>
      </form>
      <p className="mt-4 text-sm text-slate-600">
        {t("auth.noAccount")}{" "}
        <Link className="underline" href="/signup">
          {t("auth.createOne")}
        </Link>
      </p>
    </Card>
  );
}
