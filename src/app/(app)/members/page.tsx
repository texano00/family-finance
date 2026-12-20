import { getTranslations } from "next-intl/server";
import { getDb } from "@/server/db/client";
import { requirePageFamily } from "@/server/page-context";
import { listFamilyDirectory } from "@/server/services/members";
import { Card, ErrorBanner } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Field, Input } from "@/components/ui/field";
import { gravatarUrl } from "@/lib/avatar";
import {
  changeRoleAction,
  inviteAction,
  removeMemberAction,
  revokeInviteAction,
} from "@/app/actions";

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; inviteUrl?: string }>;
}) {
  const { membership } = await requirePageFamily();
  const t = await getTranslations();
  const params = await searchParams;
  const isAdmin = membership.role === "admin";
  const directory = listFamilyDirectory(getDb(), membership.familyId);
  const statusLabel = (status: string) => {
    if (status === "pending") return t("status.pending");
    if (status === "accepted") return t("status.accepted");
    if (status === "revoked") return t("status.revoked");
    return t("status.expired");
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("members.title")}</h1>
      <ErrorBanner code={params.error} />
      {params.inviteUrl ? (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm">
          {t("members.inviteLinkNote")}{" "}
          <code className="break-all">{params.inviteUrl}</code>
        </div>
      ) : null}
      {!isAdmin ? <p className="text-sm text-slate-600">{t("members.adminOnly")}</p> : null}

      <Card title={t("members.activeMembers")}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-600">
                <th className="py-2">{t("members.name")}</th>
                <th className="py-2">{t("members.email")}</th>
                <th className="py-2">{t("members.role")}</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {directory.members.map((member) => (
                <tr key={member.id} className="border-b border-slate-100">
                  <td className="py-2">
                    <span className="flex items-center gap-2">
                      <Avatar
                        name={member.displayName}
                        src={gravatarUrl(member.email, 64)}
                        size={28}
                      />
                      <span>{member.displayName}</span>
                    </span>
                  </td>
                  <td className="py-2 text-xs">{member.email}</td>
                  <td className="py-2">
                    {member.role === "admin" ? t("members.admin") : t("members.memberRole")}
                    {member.status === "removed" ? ` (${t("members.removed")})` : ""}
                  </td>
                  <td className="py-2 text-right">
                    {isAdmin && member.status === "active" && member.id !== membership.membershipId ? (
                      <div className="flex justify-end gap-2">
                        <form action={changeRoleAction}>
                          <input type="hidden" name="membershipId" value={member.id} />
                          <input
                            type="hidden"
                            name="role"
                            value={member.role === "admin" ? "member" : "admin"}
                          />
                          <button className="text-xs underline" type="submit">
                            {member.role === "admin" ? t("members.demote") : t("members.promote")}
                          </button>
                        </form>
                        <form action={removeMemberAction}>
                          <input type="hidden" name="membershipId" value={member.id} />
                          <button className="text-xs text-red-700 underline" type="submit">
                            {t("members.remove")}
                          </button>
                        </form>
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {isAdmin ? (
        <Card title={t("members.inviteTitle")}>
          <form action={inviteAction} className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <div className="w-full min-w-0 flex-1 sm:min-w-64">
              <Field label={t("members.email")}>
                <Input type="email" name="email" required />
              </Field>
            </div>
            <Button>{t("members.createInvitation")}</Button>
          </form>
          <p className="mt-3 text-xs text-slate-500">{t("members.inviteHint")}</p>
        </Card>
      ) : null}

      <Card title={t("members.invitations")}>
        {directory.invitations.length === 0 ? (
          <p className="text-sm text-slate-600">{t("members.noInvitations")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-600">
                  <th className="py-2">{t("members.email")}</th>
                  <th className="py-2">{t("members.status")}</th>
                  <th className="py-2">{t("members.expires")}</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {directory.invitations.map((invitation) => (
                  <tr key={invitation.id} className="border-b border-slate-100">
                    <td className="py-2 text-xs">{invitation.email}</td>
                    <td className="py-2">{statusLabel(invitation.status)}</td>
                    <td className="py-2 text-xs">{invitation.expiresAt.slice(0, 10)}</td>
                    <td className="py-2 text-right">
                      {isAdmin && invitation.status === "pending" ? (
                        <form action={revokeInviteAction}>
                          <input type="hidden" name="invitationId" value={invitation.id} />
                          <button className="text-xs underline" type="submit">
                            {t("members.revoke")}
                          </button>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
