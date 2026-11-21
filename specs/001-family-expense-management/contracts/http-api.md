# HTTP API Contracts

**Date**: 2026-11-21 | **Plan**: [plan.md](../plan.md) | **Data model**: [data-model.md](../data-model.md)

All routes are served by the single Next.js application. Except for signup, login, and invitation
acceptance, every request requires a valid session cookie. The session's membership determines the
family and the role; **no request body or query parameter can select a family**.

## Conventions

- Content type: `application/json; charset=utf-8` (except CSV and database exports).
- Money: integer minor units in JSON (`amountMinor`), plus the family currency in read responses.
- Dates: `YYYY-MM-DD`; instants: ISO-8601 UTC.
- Errors:

```json
{ "error": { "code": "SHARE_SUM_MISMATCH", "message": "Shares must sum to 12000", "fields": { "shares": "..." } } }
```

- Status codes: `400` malformed body, `401` no/expired session, `403` role not allowed, `404`
  not found **or belongs to another family**, `409` conflict (duplicate email, last admin),
  `422` domain validation failure.

## Authentication

### `POST /api/signup`

Public. Creates a user and a session.

```json
{ "email": "a@example.com", "displayName": "Ada", "password": "min 10 chars" }
```

`201` → `{ "user": { "id", "email", "displayName" } }` + `Set-Cookie: sid=...`.

Errors: `409 EMAIL_TAKEN`, `422 WEAK_PASSWORD`.

### `POST /api/auth/login`

Public. `{ "email", "password" }` → `200` + session cookie; `401 INVALID_CREDENTIALS`.

### `POST /api/auth/logout`

Deletes the session row and clears the cookie. `204`.

## Families

### `POST /api/families`

Creates a family; the authenticated user becomes its first admin and active member.
`{ "name": "Rossi", "currency": "EUR" }` → `201 { "family": { "id", "name", "currency" } }`.

Errors: `409 ALREADY_IN_FAMILY` (one family per person), `422 INVALID_CURRENCY`.

### `GET /api/families/current`

`200 { "id", "name", "currency", "memberCount", "pendingInvitations" }`.

## Invitations and members

### `POST /api/invitations` — admin only

`{ "email": "b@example.com" }` → `201 { "invitation": { "id", "email", "expiresAt" }, "inviteUrl": "https://…/invite/{token}" }`.

`inviteUrl` is always returned so the UI can offer copy-to-clipboard when SMTP is not configured.
Errors: `403 ADMIN_ONLY`, `409 ALREADY_ACTIVE`, `409 PENDING_EXISTS`,
`409 EMAIL_IN_OTHER_FAMILY`.

### `GET /invite/[token]` (page)

Public. Renders the acceptance form. `404` for unknown, used, revoked, or expired tokens.

### `POST /api/invitations/[token]/accept`

Public. `{ "displayName", "password" }` → `201` + session cookie; creates the user if the email is
new, creates an active `member` membership, marks the invitation accepted.
Errors: `404 INVALID_INVITATION`, `409 EMAIL_TAKEN` (when the email already has an account,
acceptance instead requires login and returns `401 ACCOUNT_EXISTS`).

### `POST /api/invitations/[id]/revoke` — admin only

`204`. Errors: `404`, `409 NOT_PENDING`.

### `GET /api/members`

`200 { "members": [ { "id", "displayName", "email", "role", "status", "joinedAt" } ], "invitations": [ { "id", "email", "status", "expiresAt" } ] }`

Visible to every active member (FR-011).

### `PATCH /api/members/[id]` — admin only

`{ "role": "admin" | "member" }` → `200 { "member": {...} }`.
Errors: `403 ADMIN_ONLY`, `409 LAST_ADMIN`, `404`.

### `DELETE /api/members/[id]` — admin only

Removes the member, deletes their sessions, keeps their shares. `204`.
Errors: `403 ADMIN_ONLY`, `409 LAST_ADMIN`, `404`.

Non-admin access to any `POST/PATCH/DELETE` under `/api/invitations` and `/api/members` returns
`403 ADMIN_ONLY` with no state change (SC-008).

## Expenses

### `GET /api/expenses?from&to&kind&page`

`200`:

```json
{
  "expenses": [
    {
      "id": "…", "kind": "one_time", "description": "Groceries",
      "amountMinor": 9000, "currency": "EUR", "expenseDate": "2026-11-02",
      "payerMembershipId": "…",
      "shares": [ { "membershipId": "…", "shareMinor": 3000 } ]
    }
  ],
  "totals": { "amountMinor": 9000, "currency": "EUR" },
  "page": { "number": 1, "size": 50, "total": 1 }
}
```

### `POST /api/expenses`

```json
{
  "kind": "one_time",
  "description": "Groceries",
  "amountMinor": 9000,
  "expenseDate": "2026-11-02",
  "payerMembershipId": "…",
  "participants": ["…", "…", "…"],
  "split": { "mode": "equal" }
}
```

`split` may be `{ "mode": "amounts", "values": { "<membershipId>": 4500, "<membershipId>": 4500 } }`
or `{ "mode": "percentages", "values": { "…": 50, "…": 50 } }`.

`201 { "expense": { … } }`.
Errors: `422 SHARE_SUM_MISMATCH`, `422 NEGATIVE_SHARE`, `422 PAYER_NOT_MEMBER`,
`422 PARTICIPANT_NOT_ACTIVE`, `422 INVALID_AMOUNT_PRECISION`, `403` if not an active member.

### `PATCH /api/expenses/[id]`

Same body as create (any active member). Replaces shares transactionally. `200`.
Editing a generated recurring occurrence is allowed and detaches it from future regeneration.

### `DELETE /api/expenses/[id]`

`204`; balances recompute on read.

## Recurring expenses

### `POST /api/recurring`

```json
{
  "description": "Rent", "amountMinor": 80000, "payerMembershipId": "…",
  "participants": ["…", "…"], "split": { "mode": "equal" },
  "frequency": "monthly", "startDate": "2026-01-01", "endDate": "2026-12-31"
}
```

`201 { "group": { "id", … }, "occurrences": 12 }`.
Materializes all occurrences immediately (R5). `422 END_BEFORE_START`.

### `PATCH /api/recurring/[id]`

Same body. Deletes unelapsed future occurrences, regenerates them from the new definition, keeps
elapsed ones untouched. `200 { "regenerated": 5 }`. `409 PAST_ONLY_CHANGE` if the new window ends in
the past.

### `DELETE /api/recurring/[id]`

Deletes future occurrences, marks the group canceled, keeps the past. `204`.

## Mortgages

### `POST /api/mortgages`

```json
{
  "description": "Home mortgage",
  "principalMinor": 10000000,
  "taegBp": 345,
  "termMonths": 240,
  "firstDueDate": "2026-01-01",
  "amortizationPlan": "french",
  "contributionBasis": "principal_only",
  "payerMembershipId": "…",
  "participants": ["…", "…"],
  "split": { "mode": "equal" }
}
```

`201 { "mortgage": { "id", "computedInterestMinor", "computedTotalMinor", "installmentCount" } }`.
Errors: `422 INVALID_TERM`, `422 INVALID_RATE`, `422 PAYER_NOT_MEMBER`.

### `GET /api/mortgages/[id]/schedule`

`200`:

```json
{
  "mortgage": { "id", "principalMinor", "taegBp", "termMonths", "plan", "basis" },
  "installments": [
    { "index": 1, "dueDate": "2026-02-01", "principalMinor": 30000,
      "interestMinor": 28750, "totalMinor": 58750, "payerOutlayMinor": 58750,
      "shares": [ { "membershipId": "…", "shareMinor": 15000 } ] }
  ],
  "totals": { "principalMinor": 10000000, "interestMinor": 4100000,
              "familySharedMinor": 10000000, "payerOutlayMinor": 14100000 }
}
```

The `totals.familySharedMinor − totals.payerOutlayMinor` difference is exactly the interest the payer
bears alone under `principal_only` (FR-023, FR-026).

### `PATCH /api/mortgages/[id]` / `DELETE /api/mortgages/[id]`

Future installments only, same semantics as recurring groups.

## Balances and dashboard

### `GET /api/balances`

`200`:

```json
{
  "currency": "EUR",
  "members": [
    { "membershipId": "…", "displayName": "Ada", "paidMinor": 9000, "owedMinor": 3000,
      "netMinor": 6000, "status": "active" }
  ],
  "check": { "sumNetMinor": 0 }
}
```

`sumNetMinor` is always `0`; a non-zero value is a server error (INV-2).

### `GET /api/dashboard?from=2026-01-01&to=2026-12-31&kinds=one_time,recurring,mortgage_installment`

`200`:

```json
{
  "currency": "EUR",
  "members": [ { "membershipId": "…", "displayName": "Ada", "paidMinor": 9000,
                 "owedMinor": 3000, "netMinor": 6000 } ],
  "byKind": [ { "kind": "mortgage_installment", "amountMinor": 58750 } ],
  "check": { "sumNetMinor": 0 }
}
```

Chart data comes from this single response so charts and ledger cannot diverge (FR-030).

## Export

### `GET /api/export/transactions`

`200 text/csv` with columns:
`date,kind,description,amount,currency,payer,participant,share`. One row per share.
`Content-Disposition: attachment; filename="transactions.csv"`.

### `GET /api/export/database`

`200 application/vnd.sqlite3` produced with the SQLite online backup API.
`Content-Disposition: attachment; filename="personal-finance-YYYYMMDD.sqlite"`.

Both are available to every active member (FR-027, Principle IV).
