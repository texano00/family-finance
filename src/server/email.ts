import nodemailer from "nodemailer";
import { getMessage, interpolate } from "@/i18n/messages";

export interface InvitationEmail {
  to: string;
  familyName: string;
  inviterName: string;
  url: string;
  expiresAt: string;
  locale: string;
}

/**
 * Sends the invitation when SMTP is configured. Failure is logged and never blocks the invitation
 * itself: the admin can always share the generated link manually.
 */
export async function sendInvitationEmail(input: InvitationEmail): Promise<void> {
  const host = process.env.SMTP_HOST;
  if (!host) return;

  const days = Math.max(
    1,
    Math.ceil((new Date(input.expiresAt).getTime() - Date.now()) / 86_400_000)
  );
  const values = {
    family: input.familyName,
    inviter: input.inviterName,
    name: input.to.split("@")[0],
    days,
    url: input.url,
  };

  try {
    const transporter = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: Number(process.env.SMTP_PORT ?? 587) === 465,
      auth:
        process.env.SMTP_USER && process.env.SMTP_PASSWORD
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
          : undefined,
    });

    await transporter.sendMail({
      from: process.env.SMTP_FROM ?? "no-reply@localhost",
      to: input.to,
      subject: interpolate(getMessage(input.locale, "emails.invitation.subject"), values),
      text: interpolate(getMessage(input.locale, "emails.invitation.body"), values),
    });
  } catch (error) {
    console.error("Invitation email failed; the copy-link fallback remains available", error);
  }
}
