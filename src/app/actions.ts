"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { parseMoney } from "@/lib/money";
import { getDb } from "@/server/db/client";
import { HttpError } from "@/server/http/errors";
import { getAuthContext, setSessionCookie, clearSessionCookie } from "@/server/auth/session";
import { login, logout, signup } from "@/server/services/auth";
import { createFamily } from "@/server/services/families";
import { acceptInvitation, createInvitation, revokeInvitation } from "@/server/services/invitations";
import { changeRole, removeMember } from "@/server/services/members";
import {
  saveCoopalleanzaConfig,
  syncCoopalleanza,
} from "@/server/services/coopalleanza";
import { createExpense, deleteExpense, updateExpense } from "@/server/services/expenses";
import { saveEniplenitudeConfig, syncEniplenitude } from "@/server/services/eniplenitude";
import { saveUnipolmoveConfig, syncUnipolmove } from "@/server/services/unipolmove";
import { cancelIncome, createIncome } from "@/server/services/income";
import { cancelRecurring, createRecurring } from "@/server/services/recurring";
import {
  cancelMortgage,
  createMortgage,
  deleteMortgage,
  updateMortgage,
} from "@/server/services/mortgages";

function errorCode(error: unknown): string {
  if (error instanceof HttpError) return error.code;
  if (error instanceof ZodError) return "VALIDATION_FAILED";
  if (error instanceof Error && /^[A-Z_]+$/.test(error.message)) return error.message;
  console.error(error);
  return "INTERNAL_ERROR";
}

function text(form: FormData, key: string): string {
  return String(form.get(key) ?? "").trim();
}

function withError(path: string, error: unknown): never {
  redirect(`${path}?error=${encodeURIComponent(errorCode(error))}`);
}

async function familyContext(path: string) {
  const context = await getAuthContext();
  if (!context) redirect(`/login?next=${encodeURIComponent(path)}`);
  if (!context.membership) redirect("/onboarding");
  return context;
}

export async function signupAction(form: FormData): Promise<void> {
  let result: Awaited<ReturnType<typeof signup>>;
  try {
    result = await signup(getDb(), {
      email: text(form, "email"),
      displayName: text(form, "displayName"),
      password: text(form, "password"),
    });
  } catch (error) {
    withError("/signup", error);
  }
  await setSessionCookie(result.sessionId);
  redirect("/onboarding");
}

export async function loginAction(form: FormData): Promise<void> {
  const next = text(form, "next") || "/dashboard";
  let result: Awaited<ReturnType<typeof login>>;
  try {
    result = await login(getDb(), {
      email: text(form, "email"),
      password: text(form, "password"),
    });
  } catch (error) {
    withError("/login", error);
  }
  await setSessionCookie(result.sessionId);
  redirect(next);
}

export async function logoutAction(): Promise<void> {
  const context = await getAuthContext();
  if (context) logout(getDb(), context.user.sessionId);
  await clearSessionCookie();
  redirect("/login");
}

export async function createFamilyAction(form: FormData): Promise<void> {
  const context = await getAuthContext();
  if (!context) redirect("/login");
  try {
    createFamily(getDb(), context.user.userId, {
      name: text(form, "name"),
      currency: text(form, "currency") || "EUR",
    });
  } catch (error) {
    withError("/onboarding", error);
  }
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

export async function inviteAction(form: FormData): Promise<void> {
  const context = await familyContext("/members");
  if (context.membership?.role !== "admin") redirect("/members?error=ADMIN_ONLY");
  try {
    const invitation = createInvitation(
      getDb(),
      {
        familyId: context.membership.familyId,
        membershipId: context.membership.membershipId,
      },
      { email: text(form, "email") }
    );
    revalidatePath("/members");
    redirect(`/members?inviteUrl=${encodeURIComponent(invitation.inviteUrl)}`);
  } catch (error) {
    if (error instanceof Error && error.message === "NEXT_REDIRECT") throw error;
    withError("/members", error);
  }
}

export async function revokeInviteAction(form: FormData): Promise<void> {
  const context = await familyContext("/members");
  if (context.membership?.role !== "admin") redirect("/members?error=ADMIN_ONLY");
  try {
    revokeInvitation(getDb(), context.membership.familyId, text(form, "invitationId"));
  } catch (error) {
    withError("/members", error);
  }
  revalidatePath("/members");
  redirect("/members");
}

export async function acceptInviteAction(form: FormData): Promise<void> {
  const token = text(form, "token");
  const context = await getAuthContext();
  let result: Awaited<ReturnType<typeof acceptInvitation>>;
  try {
    result = await acceptInvitation(
      getDb(),
      token,
      {
        displayName: text(form, "displayName") || undefined,
        password: text(form, "password") || undefined,
      },
      context?.user.userId
    );
  } catch (error) {
    withError(`/invite/${token}`, error);
  }
  if (result.sessionId) await setSessionCookie(result.sessionId);
  redirect("/dashboard");
}

export async function changeRoleAction(form: FormData): Promise<void> {
  const context = await familyContext("/members");
  if (context.membership?.role !== "admin") redirect("/members?error=ADMIN_ONLY");
  try {
    changeRole(
      getDb(),
      context.membership.familyId,
      text(form, "membershipId"),
      text(form, "role") === "admin" ? "admin" : "member"
    );
  } catch (error) {
    withError("/members", error);
  }
  revalidatePath("/members");
  redirect("/members");
}

export async function removeMemberAction(form: FormData): Promise<void> {
  const context = await familyContext("/members");
  if (context.membership?.role !== "admin") redirect("/members?error=ADMIN_ONLY");
  try {
    removeMember(getDb(), context.membership.familyId, text(form, "membershipId"));
  } catch (error) {
    withError("/members", error);
  }
  revalidatePath("/members");
  redirect("/members");
}

function collectSplit(
  form: FormData,
  participants: string[],
  currency: string
): { mode: "equal" | "amounts" | "percentages"; values?: Record<string, number> } {
  const mode = (text(form, "splitMode") || "equal") as "equal" | "amounts" | "percentages";
  if (mode === "equal") return { mode };
  const values: Record<string, number> = {};
  for (const participant of participants) {
    const raw = text(form, `value_${participant}`);
    if (!raw) continue;
    values[participant] = mode === "amounts" ? parseMoney(raw, currency) : Number(raw);
  }
  return { mode, values };
}

function expensePayload(context: NonNullable<Awaited<ReturnType<typeof getAuthContext>>>, form: FormData) {
  const participants = form.getAll("participants").map(String);
  const currency = context.membership!.currency;
  return {
    description: text(form, "description"),
    amountMinor: parseMoney(text(form, "amount"), currency),
    expenseDate: text(form, "expenseDate"),
    payerMembershipId: text(form, "payerMembershipId"),
    participants,
    split: collectSplit(form, participants, currency),
  };
}

export async function createExpenseAction(form: FormData): Promise<void> {
  const context = await familyContext("/expenses/new");
  try {
    createExpense(
      getDb(),
      {
        familyId: context.membership!.familyId,
        currency: context.membership!.currency,
        membershipId: context.membership!.membershipId,
      },
      expensePayload(context, form)
    );
  } catch (error) {
    withError("/expenses/new", error);
  }
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  redirect("/expenses");
}

export async function createRecurringAction(form: FormData): Promise<void> {
  const context = await familyContext("/recurring");
  try {
    createRecurring(
      getDb(),
      {
        familyId: context.membership!.familyId,
        currency: context.membership!.currency,
        membershipId: context.membership!.membershipId,
      },
      {
        ...expensePayload(context, form),
        frequency: text(form, "frequency"),
        startDate: text(form, "startDate"),
        endDate: text(form, "endDate"),
      }
    );
  } catch (error) {
    withError("/recurring", error);
  }
  revalidatePath("/recurring");
  revalidatePath("/dashboard");
  redirect("/recurring");
}

export async function createIncomeAction(form: FormData): Promise<void> {
  const context = await familyContext("/income");
  const participants = form.getAll("participants").map(String);
  const currency = context.membership!.currency;
  try {
    createIncome(
      getDb(),
      {
        familyId: context.membership!.familyId,
        currency,
        membershipId: context.membership!.membershipId,
      },
      {
        kind: text(form, "kind") || "recurring",
        description: text(form, "description"),
        amountMinor: parseMoney(text(form, "amount"), currency),
        receiverMembershipId: text(form, "receiverMembershipId"),
        participants,
        split: collectSplit(form, participants, currency),
        frequency: text(form, "frequency") || "monthly",
        startDate: text(form, "startDate"),
        endDate: text(form, "endDate") || undefined,
      }
    );
  } catch (error) {
    withError("/income", error);
  }
  revalidatePath("/income");
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  redirect("/income");
}

export async function cancelIncomeAction(form: FormData): Promise<void> {
  const context = await familyContext("/income");
  try {
    cancelIncome(getDb(), context.membership!.familyId, text(form, "sourceId"));
  } catch (error) {
    withError("/income", error);
  }
  revalidatePath("/income");
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  redirect("/income");
}

export async function cancelRecurringAction(form: FormData): Promise<void> {
  const context = await familyContext("/recurring");
  try {
    cancelRecurring(getDb(), context.membership!.familyId, text(form, "groupId"));
  } catch (error) {
    withError("/recurring", error);
  }
  revalidatePath("/recurring");
  redirect("/recurring");
}

function numberField(form: FormData, key: string): number | undefined {
  const raw = text(form, key).replace(",", ".");
  if (!raw) return undefined;
  return Number(raw);
}

function mortgagePayload(
  context: NonNullable<Awaited<ReturnType<typeof getAuthContext>>>,
  form: FormData
) {
  const participants = form.getAll("participants").map(String);
  const interestSharePercent = numberField(form, "interestSharePercent");
  return {
    description: text(form, "description") || "Mortgage",
    principalMinor: parseMoney(text(form, "principal"), context.membership!.currency),
    taegBp: Math.round(Number((text(form, "taeg") || "0").replace(",", ".")) * 100),
    termMonths: Number(text(form, "termMonths")),
    firstDueDate: text(form, "firstDueDate"),
    amortizationPlan: text(form, "amortizationPlan"),
    ...(interestSharePercent !== undefined
      ? { interestSharePercent }
      : { contributionBasis: text(form, "contributionBasis") || "principal_only" }),
    payerMembershipId: text(form, "payerMembershipId"),
    participants,
    split: { mode: "equal" as const },
  };
}

export async function createMortgageAction(form: FormData): Promise<void> {
  const context = await familyContext("/mortgage");
  try {
    createMortgage(
      getDb(),
      {
        familyId: context.membership!.familyId,
        currency: context.membership!.currency,
        membershipId: context.membership!.membershipId,
      },
      mortgagePayload(context, form)
    );
  } catch (error) {
    withError("/mortgage", error);
  }
  revalidatePath("/mortgage");
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  redirect("/mortgage");
}

export async function updateMortgageAction(form: FormData): Promise<void> {
  const mortgageId = text(form, "mortgageId");
  const context = await familyContext(`/mortgage/${mortgageId}/edit`);
  try {
    updateMortgage(
      getDb(),
      {
        familyId: context.membership!.familyId,
        currency: context.membership!.currency,
        membershipId: context.membership!.membershipId,
      },
      mortgageId,
      mortgagePayload(context, form)
    );
  } catch (error) {
    withError(`/mortgage/${mortgageId}/edit`, error);
  }
  revalidatePath("/mortgage");
  revalidatePath(`/mortgage/${mortgageId}`);
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  redirect(`/mortgage/${mortgageId}`);
}

export async function deleteMortgageAction(form: FormData): Promise<void> {
  const context = await familyContext("/mortgage");
  try {
    deleteMortgage(getDb(), context.membership!.familyId, text(form, "mortgageId"));
  } catch (error) {
    withError("/mortgage", error);
  }
  revalidatePath("/mortgage");
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  redirect("/mortgage");
}

export async function cancelMortgageAction(form: FormData): Promise<void> {
  const context = await familyContext("/mortgage");
  try {
    cancelMortgage(getDb(), context.membership!.familyId, text(form, "mortgageId"));
  } catch (error) {
    withError("/mortgage", error);
  }
  revalidatePath("/mortgage");
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  redirect("/mortgage");
}

export async function updateExpenseAction(form: FormData): Promise<void> {
  const expenseId = text(form, "expenseId");
  const context = await familyContext(`/expenses/${expenseId}`);
  try {
    updateExpense(
      getDb(),
      {
        familyId: context.membership!.familyId,
        currency: context.membership!.currency,
        membershipId: context.membership!.membershipId,
      },
      expenseId,
      expensePayload(context, form)
    );
  } catch (error) {
    withError(`/expenses/${expenseId}`, error);
  }
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  redirect("/expenses");
}

export async function deleteExpenseAction(form: FormData): Promise<void> {
  const context = await familyContext("/expenses");
  try {
    deleteExpense(getDb(), context.membership!.familyId, text(form, "expenseId"));
  } catch (error) {
    withError("/expenses", error);
  }
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  redirect("/expenses");
}

export async function saveEniplenitudeConfigAction(form: FormData): Promise<void> {
  const context = await familyContext("/settings");
  const password = String(form.get("password") ?? "");
  try {
    saveEniplenitudeConfig(
      getDb(),
      {
        familyId: context.membership!.familyId,
        membershipId: context.membership!.membershipId,
      },
      {
        username: text(form, "username"),
        ...(password.length > 0 ? { password } : {}),
        enabled: form.get("enabled") === "on",
        frequency: text(form, "frequency") || "daily",
        payerMembershipId: text(form, "payerMembershipId"),
        participants: form.getAll("participants").map(String),
      }
    );
  } catch (error) {
    withError("/settings", error);
  }
  revalidatePath("/settings");
  redirect("/settings?integration=saved");
}

export async function syncEniplenitudeNowAction(_form: FormData): Promise<void> {
  const context = await familyContext("/settings");
  let result: Awaited<ReturnType<typeof syncEniplenitude>>;
  try {
    result = await syncEniplenitude(getDb(), context.membership!.familyId);
  } catch (error) {
    withError("/settings", error);
  }
  revalidatePath("/settings");
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  redirect(`/settings?synced=1&imported=${result.imported}&skipped=${result.skipped}`);
}

export async function saveCoopalleanzaConfigAction(form: FormData): Promise<void> {
  const context = await familyContext("/settings");
  const password = String(form.get("password") ?? "");
  const session = String(form.get("session") ?? "");
  try {
    saveCoopalleanzaConfig(
      getDb(),
      {
        familyId: context.membership!.familyId,
        membershipId: context.membership!.membershipId,
      },
      {
        username: text(form, "coopUsername"),
        ...(password.length > 0 ? { password } : {}),
        ...(session.trim().length > 0 ? { session } : {}),
        enabled: form.get("coopEnabled") === "on",
        frequency: text(form, "coopFrequency") || "daily",
        payerMembershipId: text(form, "coopPayerMembershipId"),
        participants: form.getAll("coopParticipants").map(String),
      }
    );
  } catch (error) {
    withError("/settings", error);
  }
  revalidatePath("/settings");
  redirect("/settings?coopSaved=1");
}

export async function syncCoopalleanzaNowAction(_form: FormData): Promise<void> {
  const context = await familyContext("/settings");
  let result: Awaited<ReturnType<typeof syncCoopalleanza>>;
  try {
    result = await syncCoopalleanza(getDb(), context.membership!.familyId);
  } catch (error) {
    withError("/settings", error);
  }
  revalidatePath("/settings");
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  redirect(
    `/settings?coopSynced=1&coopImported=${result.imported}&coopSkipped=${result.skipped}`
  );
}

export async function saveUnipolmoveConfigAction(form: FormData): Promise<void> {
  const context = await familyContext("/settings");
  const username = text(form, "unipolUsername");
  const password = String(form.get("password") ?? "");
  try {
    saveUnipolmoveConfig(
      getDb(),
      {
        familyId: context.membership!.familyId,
        membershipId: context.membership!.membershipId,
      },
      {
        ...(username ? { username } : {}),
        ...(password.length > 0 ? { password } : {}),
        enabled: form.get("unipolEnabled") === "on",
        frequency: text(form, "unipolFrequency") || "daily",
        payerMembershipId: text(form, "unipolPayerMembershipId"),
        participants: form.getAll("unipolParticipants").map(String),
      }
    );
  } catch (error) {
    withError("/settings", error);
  }
  revalidatePath("/settings");
  redirect("/settings?unipolSaved=1");
}

export async function syncUnipolmoveNowAction(_form: FormData): Promise<void> {
  const context = await familyContext("/settings");
  let result: Awaited<ReturnType<typeof syncUnipolmove>>;
  try {
    result = await syncUnipolmove(getDb(), context.membership!.familyId);
  } catch (error) {
    withError("/settings", error);
  }
  revalidatePath("/settings");
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  redirect(
    `/settings?unipolSynced=1&unipolImported=${result.imported}&unipolSkipped=${result.skipped}`
  );
}
