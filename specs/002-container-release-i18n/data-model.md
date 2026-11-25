# Data Model: Container Release and Italian/English Localization

**Date**: 2026-11-21 | **Plan**: [plan.md](./plan.md) | **Spec**: [spec.md](./spec.md)

This feature adds no business tables. It extends the identity record with a language preference,
introduces repository-level catalogs with strict invariants, and defines configuration surfaces for
the delivery pipeline.

## Schema Change

### users (existing table, extended)

| Column | Type | Constraints |
|---|---|---|
| language | TEXT | NULL, CHECK IN ('it','en') |

Migration is forward-only and nullable, so existing rows remain valid (they resolve by cookie or
`Accept-Language`). Setting the language writes this column; clearing it is not exposed in v1.

## Locale Resolution

```mermaid
flowchart TD
    A[Request] --> B{Signed-in member?}
    B -- yes --> C{users.language set?}
    C -- yes --> D[Use stored language]
    C -- no --> E{NEXT_LOCALE cookie valid?}
    B -- no --> E
    E -- yes --> F[Use cookie language]
    E -- no --> G[Primary Accept-Language]
    G -- it* --> H[it]
    G -- other / unsupported --> I[en]
```

Precedence: **account → cookie → Accept-Language → en**. The resolved locale is attached to the
request context and never inferred again inside components.

## Translation Catalog

### File shape

```json
{
  "expenses": {
    "title": "Expenses",
    "summary": "{count, plural, one {# expense} other {# expenses}}",
    "sharesRemaining": "Remaining to assign: {amount}"
  },
  "emails": {
    "invitation": {
      "subject": "You are invited to {family}",
      "body": "Hi {name}, {inviter} invited you to join {family}."
    }
  }
}
```

### Invariants

- **CAT-1 (parity)**: `messages/en.json` and `messages/it.json` expose exactly the same key set.
- **CAT-2 (non-empty)**: no value is an empty string or whitespace.
- **CAT-3 (ICU validity)**: every value parses as a valid ICU message.
- **CAT-4 (argument parity)**: both locales declare the same interpolation and plural arguments for
  a key.
- **CAT-5 (usage)**: every key is referenced by at least one source file; no dead keys.
- **CAT-6 (fallback)**: a missing value at runtime resolves to English and is logged; a raw key is
  never rendered.

### Key naming

- Nested namespace matching a screen or domain: `expenses.new.title`, `mortgage.basis.principalOnly`.
- Namespaces: `common`, `nav`, `auth`, `family`, `members`, `expenses`, `recurring`, `mortgage`,
  `dashboard`, `settings`, `validation`, `errors`, `emails`.
- Keys are lower camel case; no sentences as keys; no screen-specific duplication of `common`.
- Validation keys are shared across forms (`validation.required`, `validation.amountPrecision`).

## Formatting Contracts

| Concern | Rule | Example (it / en) |
|---|---|---|
| Money | Minor units → `Intl.NumberFormat(locale, {style:'currency', currency: family.currency})` | `1.234,56 €` / `€1,234.56` |
| Date | `Intl.DateTimeFormat(locale, {dateStyle:'medium'})` | `21 nov 2026` / `Nov 21, 2026` |
| Date input | ISO `YYYY-MM-DD` in forms and transport, locale-formatted for display | `2026-11-21` |
| Percentage | Locale decimal separator, one decimal max for display | `3,45%` / `3.45%` |
| Counts | ICU plural with Italian `one`/`other` | `1 membro` / `2 membri` |
| Labels | Italian informal second person; neutral gender | — |

The family currency is always taken from the family record, never from the locale.

## Release Metadata (CI, not persisted in the app database)

| Field | Source | Example |
|---|---|---|
| commit | `github.sha` | `9f2c1ab…` |
| short commit tag | first 7 characters | `sha-9f2c1ab` |
| branch tag | default branch only | `latest` |
| version tags | `v*` tag | `1.4.0`, `1.4` |
| platforms | buildx | `linux/amd64`, `linux/arm64` |
| digest | registry response | `sha256:…` |
| provenance / SBOM | buildx attestations | attached |
| visibility | package setting | private (pull requires `docker login`) |

Re-running the same commit is idempotent: identical tags are overwritten with byte-identical
content only when the build succeeds.

## Deployment Configuration

| Variable | Required | Default | Notes |
|---|---|---|---|
| `DATABASE_PATH` | yes | `/data/app.sqlite` in Compose | Must live on the mounted volume |
| `SESSION_SECRET` | yes | — | At least 32 random bytes; never committed |
| `APP_URL` | yes | — | Used to build invitation links |
| `PORT` | no | `3000` | Container listen port |
| `HOSTNAME` | no | `0.0.0.0` | Required for health checks to reach the app |
| `SMTP_HOST` | no | — | Enables invitation email |
| `SMTP_PORT` | no | `587` | |
| `SMTP_USER` / `SMTP_PASSWORD` | no | — | |
| `SMTP_FROM` | no | — | |
| `NEXT_LOCALE` | no | — | Browser-managed cookie, not an env var |

Volume: `/data` containing `app.sqlite`, `app.sqlite-wal`, `app.sqlite-shm`, and `backups/`.

## State Transitions

| Entity | From | Trigger | To |
|---|---|---|---|
| Member language | NULL | member selects a language | `it` or `en` |
| Member language | `it` | member selects English | `en` |
| Anonymous locale | unset | visitor selects a language | cookie set (1 year) |
| Release | none | default-branch merge succeeds | published (`sha-*`, `latest`) |
| Release | none | version tag succeeds | published (`X.Y.Z`, `X.Y`, `sha-*`) |
| Release | none | any quality check fails | not published (run failed) |
