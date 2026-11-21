# HTTP API Additions: Localization and Health

**Date**: 2026-11-21 | **Plan**: [plan.md](../plan.md) | **Feature 001 API**: [../../001-family-expense-management/contracts/http-api.md](../../001-family-expense-management/contracts/http-api.md)

These additions extend the feature 001 API. Conventions (JSON envelope, error codes, status codes)
are unchanged.

## Language negotiation for HTML responses

Every page request resolves the locale in this order:

1. `users.language` for the authenticated member
2. `NEXT_LOCALE` cookie (`it` or `en`, anything else ignored)
3. Primary `Accept-Language` tag (`it-*` → `it`, otherwise `en`)
4. `en`

The response carries `Content-Language: it|en` and `Vary: Accept-Language, Cookie`. HTML is rendered
in that locale; **API responses keep stable English field names and error codes** so clients are
not locale-dependent.

## `GET /api/health`

Public, no authentication, no rate-limit-sensitive data.

- `200`:

```json
{ "status": "ok", "checks": { "database": "ok" } }
```

- `503`:

```json
{ "status": "degraded", "checks": { "database": "unavailable" } }
```

Rules:
- Performs a real database read (`SELECT 1`) on every call.
- Never returns version, host, path, stack traces, or configuration.
- `Cache-Control: no-store`.
- Used by the Compose health check; must respond within 2 seconds.

## `GET /api/me`

Authenticated. Returns the current identity and effective language.

```json
{
  "user": { "id": "…", "email": "…", "displayName": "…" },
  "membership": { "id": "…", "familyId": "…", "role": "admin", "status": "active" },
  "language": "it",
  "languageSource": "account"
}
```

`languageSource` is one of `account`, `cookie`, `accept-language`, `default`. Useful for debugging
and for the settings screen.

## `PATCH /api/me/language`

Authenticated. Persists the member's preference and is idempotent.

```json
{ "language": "it" }
```

- `200 { "language": "it" }`
- `422 UNSUPPORTED_LANGUAGE` for anything other than `it` or `en`
- `401` when unauthenticated
- Must not require re-authentication and must not invalidate the session.

The client sends this request after switching the UI; the cookie is always written client-side so
anonymous visitors persist too. A failed request shows a non-blocking warning and keeps the visual
switch (the cookie still applies on the next visit).

## `POST /api/auth/logout` (unchanged semantics)

Clears the session. The `NEXT_LOCALE` cookie is **not** cleared by logout; the account language
takes precedence at the next sign-in.

## Localized content surfaces

| Surface | Localized? | Mechanism |
|---|---|---|
| Page HTML | Yes | resolved locale at render time |
| Form validation messages | Yes | `validation.*` keys rendered client-side from the error code |
| Toast/confirmation copy | Yes | catalog keys |
| Invitation email subject/body | Yes | `emails.invitation.*` in recipient/inviter language |
| API error `code` | No | stable identifier; UI maps it to a catalog key |
| API error `message` | No | English fallback for logs and non-UI clients |
| CSV export headers | No (v1) | fixed English columns; documented in the export contract |
| Database file | N/A | data is language-independent |
