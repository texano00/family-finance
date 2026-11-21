# Quickstart: Family Expense Management

**Date**: 2026-11-21 | **Plan**: [plan.md](./plan.md) | **Spec**: [spec.md](./spec.md)

Runnable validation guide. It proves each user story end-to-end; implementation detail lives in
`tasks.md` and the source tree.

## Prerequisites

- Node.js 22 LTS and pnpm 9+
- No database server, cache, or queue: SQLite is a file
- Optional: an SMTP endpoint for real invitation emails (without it, invitations use the
  copy-link path)

## Setup

```bash
pnpm install
cp .env.example .env          # DATABASE_PATH, SESSION_SECRET, optional SMTP_*
pnpm db:migrate               # applies committed migrations to the SQLite file
pnpm dev                      # http://localhost:3000
```

Environment variables:

| Name | Required | Purpose |
|---|---|---|
| `DATABASE_PATH` | yes | SQLite file path (container: `/data/app.sqlite`) |
| `SESSION_SECRET` | yes | Signs session cookies |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASSWORD` / `SMTP_FROM` | no | Real invitation emails |
| `APP_URL` | yes | Base URL used to build invitation links |

## Automated checks

```bash
pnpm lint
pnpm typecheck
pnpm test            # Vitest: unit + integration
pnpm build
```

The test suite must cover the constitution's main-functionality list: money arithmetic and
rounding, transaction validation, balance aggregation, household scoping, and import/recurrence
parsing. `pnpm test` must pass before merge.

## Manual validation scenarios

### Story 1 — Family creation and onboarding (P1)

1. Sign up with a new email, create the family "Rossi" in EUR.
2. Open `/members`: you are listed as `admin`, status active.
3. Invite `partner@example.com`. With SMTP unset, copy the invitation URL.
4. Open the URL in a private window, accept with a display name and password.
5. **Expected**: the new person lands on `/dashboard`, is a `member`, and the member list shows the
   invitation as accepted. Opening the same link again is refused.

### Story 2 — Roles and member administration (P2)

1. As admin, promote the invited member to admin.
2. Confirm the promoted member can invite a third person.
3. As the third person (non-admin), open `/members`: lists are visible, admin actions are absent;
   calling the admin API directly returns `403` and changes nothing.
4. With exactly one admin left, try to demote or remove them.
5. **Expected**: refused with "a family must keep one admin". Removing a member with expenses leaves
   their historical shares in balances.

### Story 3 — Generic expenses (P3)

1. As member A, record a one-time expense of 90.00 paid by A, shared by A, B, C, equal split.
2. **Expected**: each owes 30.00; A paid 90.00; net balances are A +60.00, B −30.00, C −30.00 and
   sum to 0.00.
3. Create a monthly recurring expense 2026-01-01 → 2026-03-31.
4. **Expected**: exactly three occurrences (Jan, Feb, Mar). Editing the amount on 2026-02-10
   regenerates only March; January and February keep the old amount.
5. Record a 100.00 expense split equally among 3 with a custom override of 50/30/20.
6. **Expected**: shares are 50.00, 30.00, 20.00; a custom split summing to 99.99 is rejected.

### Story 4 — Mortgage (P4)

1. Create a mortgage: principal 100,000.00, TAEG 6%, term 240 months, French plan, basis
   "principal only", paid by A, shared by A and B.
2. **Expected**: the schedule has 240 installments; principal parts sum to exactly 100,000.00;
   family-shared total is 100,000.00; payer outlay is principal + interest.
3. Switch the basis to "total cost" and save (future installments only).
4. **Expected**: family-shared total becomes principal + interest, exactly the payer outlay; the
   dashboard obligation increases by the interest amount.
5. Repeat with the Italian plan.
6. **Expected**: constant principal part, decreasing total installment, principal still reconciles
   to 100,000.00.
7. Set TAEG to 0. **Expected**: both bases produce the same family obligation.
8. Use "Record this commitment as a recurring expense instead" and confirm the recurring form opens
   pre-filled.

### Story 5 — Dashboard (P5)

1. With the expenses above, open `/dashboard`.
2. **Expected**: paid-vs-owed bars and a net-balance chart show the same values as `/expenses`;
   the zero-sum indicator reads 0.00.
3. Filter to a date range that excludes January; totals and charts shrink consistently.
4. Reload with a family of exactly one member. **Expected**: neutral empty state, no error.

## Performance check

Seed 5 members and 5,000 expenses (`pnpm seed:demo`), then load `/dashboard` and confirm the charts
and totals render within 2 seconds (SC-007). The server computes all aggregates; the browser never
sums financial data.

## Backup and portability check

```bash
pnpm db:backup                # timestamped copy under data/backups
curl -b "sid=..." -O http://localhost:3000/api/export/transactions
curl -b "sid=..." -O http://localhost:3000/api/export/database
```

**Expected**: the CSV opens in a spreadsheet with one row per share; the downloaded database opens
in any SQLite client and matches the live data. Restoring while the app is stopped replaces the
file and all data reappears.

## Troubleshooting

| Symptom | Check |
|---|---|
| Invitation shows as expired | `expires_at` (7 days) and the server clock |
| `409 ALREADY_IN_FAMILY` on family creation | One family per person in v1 |
| `409 LAST_ADMIN` | Promote another member before demoting or removing |
| Dashboard totals look off | Confirm no expense shares bypass the service, and that INV-1/INV-2 tests pass |
| Invitation email never arrives | SMTP unset or misconfigured; use the copy-link path |
