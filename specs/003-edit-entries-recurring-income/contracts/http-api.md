# HTTP API Contracts

**Date**: 2026-11-25 | **Plan**: [plan.md](../plan.md) | **Data model**: [data-model.md](../data-model.md) | **Spec**: [spec.md](../spec.md)

Base conventions are inherited from `specs/001-family-expense-management/contracts/http-api.md`:
JSON bodies, integer minor units, ISO dates, session-derived family, `404` for records of another
family. Only deltas and new routes are documented here.

## Ledger kind vocabulary

`one_time`, `recurring`, `mortgage_installment`, `income`. Every request/response that accepts a
`kind` filter accepts all four.

## Expenses (ledger entries)

### `GET /api/expenses?from&to&kind&page`

Now returns ledger entries, including `kind = "income"` occurrences (credits read from
`income_shares`, receiver reported as `payer`).

```json
{
  "expenses": [
    {
      "id": "…",
      "kind": "one_time",
      "description": "Groceries",
      "amountMinor": 9000,
      "currency": "EUR",
      "expenseDate": "2026-11-02",
      "payerMembershipId": "…",
      "payerName": "Ada",
      "shares": [{ "membershipId": "…", "displayName": "Bob", "shareMinor": 4500 }]
    },
    {
      "id": "…",
      "kind": "income",
      "description": "Universal child allowance",
      "amountMinor": 30000,
      "currency": "EUR",
      "expenseDate": "2026-11-05",
      "payerMembershipId": "…",
      "payerName": "Ada",
      "shares": [{ "membershipId": "…", "displayName": "Ada", "shareMinor": 10000 }]
    }
  ],
  "total": 2
}
```

`total` counts ledger entries after filters.

### `GET /api/expenses/[id]`

`200 { "expense": { … } }` for expense kinds. An income occurrence id returns `404 NOT_FOUND` (read
it through `/api/incomes/[id]`).

### `PATCH /api/expenses/[id]`

Editable only when `kind = "one_time"`. Body:

```json
{
  "description": "Groceries",
  "amountMinor": 12000,
  "expenseDate": "2026-11-02",
  "payerMembershipId": "…",
  "participants": ["…", "…", "…"],
  "split": { "mode": "equal" }
}
```

- `200 { "ok": true, "entry": { … } }` — shares replaced; balances recomputed on next read.
- `409 KIND_NOT_EDITABLE` — `kind` is `recurring`, `mortgage_installment`, or `income`; response
  includes `{ "editHint": "series" | "mortgage" | "income" }`.
- `422` — `SHARE_SUM_MISMATCH`, `NEGATIVE_SHARE`, `NO_PARTICIPANTS`, `PARTICIPANT_NOT_ACTIVE`,
  `INVALID_AMOUNT_PRECISION`, `INVALID_DATE`. Nothing is stored.
- `404 NOT_FOUND` — unknown id or another family.

### `DELETE /api/expenses/[id]`

`204`; `409 KIND_NOT_EDITABLE` for non-one-time kinds; `404` as above.

## Incomes

### `GET /api/incomes`

`200`:

```json
{
  "sources": [
    {
      "id": "…",
      "description": "Universal child allowance",
      "amountMinor": 30000,
      "currency": "EUR",
      "receiverMembershipId": "…",
      "receiverName": "Ada",
      "beneficiaries": [{ "membershipId": "…", "displayName": "Bob", "value": null }],
      "splitMode": "equal",
      "frequency": "monthly",
      "startDate": "2026-01-01",
      "endDate": "2026-12-31",
      "occurrences": 12,
      "lastOccurrenceDate": "2026-12-01",
      "canceledAt": null,
      "updatedBy": { "membershipId": "…", "displayName": "Ada", "updatedAt": "2026-11-25T10:00:00Z" }
    }
  ]
}
```

### `POST /api/incomes`

```json
{
  "description": "Universal child allowance",
  "amountMinor": 30000,
  "receiverMembershipId": "…",
  "participants": ["…", "…", "…"],
  "split": { "mode": "equal" },
  "frequency": "monthly",
  "startDate": "2026-01-01",
  "endDate": "2026-12-31"
}
```

`201 { "source": { … }, "occurrencesCreated": 12 }`. Errors: `422 END_BEFORE_START`,
`SHARE_SUM_MISMATCH`, `NEGATIVE_SHARE`, `NO_PARTICIPANTS`, `PARTICIPANT_NOT_ACTIVE`,
`INVALID_AMOUNT_PRECISION`, `INVALID_DATE`.

### `GET /api/incomes/[id]`

`200 { "source": { … }, "occurrences": [ { "id", "occurrenceDate", "amountMinor",
"receiverMembershipId", "shares": [ { "membershipId", "displayName", "shareMinor" } ] } ] }`.

### `PATCH /api/incomes/[id]`

Same body as `POST`. Only occurrences dated on or after the save date are created, regenerated, or
removed; elapsed occurrences are untouched.

Without `"confirm": true`:

- `409 CONFIRMATION_REQUIRED` with the impact payload when any occurrence would be created,
  regenerated, or removed:

```json
{
  "error": { "code": "CONFIRMATION_REQUIRED", "message": "This change affects future occurrences" },
  "impact": {
    "occurrencesCreated": 6,
    "occurrencesRegenerated": 0,
    "occurrencesRemoved": 3,
    "firstAffectedDate": "2026-11-01",
    "amountMinor": 30000
  }
}
```

With `"confirm": true`: `200 { "impact": { … }, "occurrences": 9 }`.
Other errors: `409 CANCELED`, `422` domain codes as `POST`, `404`.

### `DELETE /api/incomes/[id]?confirm=true`

Cancels the source. Removes occurrences dated on or after the save date; returns
`200 { "occurrencesRemoved": 3 }`. Without `confirm=true` and with removable occurrences,
`409 CONFIRMATION_REQUIRED` and the same payload. `409 CANCELED` when already canceled.

## Mortgages

### `PATCH /api/mortgages/[id]`

Same body as `POST /api/mortgages`. Server recomputes the plan from the save date.

Without `"confirm": true`:

- `409 CONFIRMATION_REQUIRED` when the request would change the plan:

```json
{
  "error": { "code": "CONFIRMATION_REQUIRED", "message": "This change recalculates future installments" },
  "impact": {
    "installmentsRegenerated": 228,
    "installmentsElapsed": 12,
    "firstNewDueDate": "2027-12-01",
    "installmentMinor": 81234,
    "remainingPrincipalMinor": 11850000,
    "futureInterestMinor": 6634567,
    "totalInterestMinor": 7234567,
    "totalCostMinor": 127234567,
    "familySharedMinor": 11850000,
    "payerOutlayMinor": 127234567
  }
}
```

With `"confirm": true`: `200 { "impact": { … } }` and the schedule stored in one transaction.

Errors: `409 CANCELED`; `422 PRINCIPAL_BELOW_REPAID`, `TERM_BELOW_ELAPSED`,
`NO_FUTURE_INSTALLMENTS`, `SHARE_SUM_MISMATCH`, `NEGATIVE_SHARE`, `PARTICIPANT_NOT_ACTIVE`,
`INVALID_TERM`, `INVALID_PRINCIPAL`; `404`. A refused request stores nothing.

### `GET /api/mortgages/[id]/schedule`

Unchanged shape plus `mortgage.updatedBy` and `mortgage.updatedAt` for the attribution line.

## Dashboard and export

### `GET /api/dashboard`

- `byKind` includes `{ "kind": "income", "amountMinor": -30000 }` — signed cash flow, so the
  existing total remains a single sum.
- `members[].paidMinor` and `owedMinor` are signed: a member who only receives income has negative
  `paidMinor`. `netMinor` is unchanged in meaning.
- `check.sumNetMinor` is still `0`.

### `GET /api/export/transactions`

CSV columns unchanged: `date,kind,description,amount,currency,payer,participant,share`.
Income rows use `kind=income`, positive `amount`, `payer` = receiver, `participant` = beneficiary,
`share` = credited amount. Totals reconcile by kind (SC-014).

## New error codes (map to `errors.<CODE>`)

| Code | Status | Meaning |
|---|---|---|
| `KIND_NOT_EDITABLE` | 409 | The entry is derived from a series or a mortgage and cannot be edited individually |
| `CONFIRMATION_REQUIRED` | 409 | The save changes or removes generated rows; resend with `confirm: true` after showing the impact |
| `PRINCIPAL_BELOW_REPAID` | 422 | Edited principal is not above the principal already repaid |
| `TERM_BELOW_ELAPSED` | 422 | Edited term is shorter than the elapsed installment count |
| `NO_FUTURE_INSTALLMENTS` | 422 | No future installment remains to absorb a plan change |
| `NO_BENEFICIARIES` | 422 | Income has no beneficiary |
| `INVALID_SPLIT_VALUES` | 422 | Stored/edited split values cannot be parsed |
