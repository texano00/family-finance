import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { findInvitationByToken } from "@/server/services/invitations";
import { getAuthContext } from "@/server/auth/session";
import { Card, ErrorBanner } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { acceptInviteAction } from "@/app/actions";

export default async function InvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { token } = await params;
  const query = await searchParams;
  const invitation = findInvitationByToken(getDb(), token);
  if (!invitation || invitation.status !== "pending") notFound();

  const context = await getAuthContext();
  const t = await getTranslations();

  return (
    <Card title={t("auth.inviteTitle", { family: invitation.familyName })}>
      <p className="mb-4 text-sm text-slate-600">
        {t("auth.inviteIntro", {
          inviter: invitation.inviterName,
          email: invitation.email,
          date: invitation.expiresAt.slice(0, 10),
        })}
      </p>
      <ErrorBanner code={query.error} />
      <form action={acceptInviteAction} className="space-y-4">
        <input type="hidden" name="token" value={token} />
        {context ? (
          <p className="text-sm">
            {t("auth.inviteSignedIn", { email: context.user.email })}
          </p>
        ) : (
          <>
            <Field label={t("auth.displayName")}>
              <Input name="displayName" required maxLength={80} />
            </Field>
            <Field label={t("auth.password")} hint={t("auth.passwordHint")}>
              <Input type="password" name="password" required minLength={10} />
            </Field>
          </>
        )}
        <Button>{t("auth.acceptInvitation")}</Button>
      </form>
    </Card>
  );
}
