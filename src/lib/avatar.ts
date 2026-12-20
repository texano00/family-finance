import { createHash } from "node:crypto";

/**
 * Builds a Gravatar URL from an email address. Gravatar uses the MD5 hash of the
 * lowercased, trimmed email. Returns an empty string when no email is available
 * so callers can fall back to initials.
 */
export function gravatarUrl(email: string | null | undefined, size = 80): string {
  const normalized = (email ?? "").trim().toLowerCase();
  if (!normalized) return "";
  const hash = createHash("md5").update(normalized).digest("hex");
  return `https://www.gravatar.com/avatar/${hash}?s=${size}&d=identicon&r=g`;
}
