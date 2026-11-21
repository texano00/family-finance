# Implementation Plan: Family Expense Management

**Branch**: `001-family-expense-management` | **Date**: 2026-11-21 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-family-expense-management/spec.md`

## Summary

Deliver the first release of the family finance monolith: invite-only family membership with
admin/member roles, one-time and recurring generic expenses, a mortgage expense type driven by
TAEG with French or Italian amortization and a payer-chosen contribution basis, and a dashboard
that charts how costs are distributed among members. The whole feature ships as one Next.js
application backed by a single SQLite file, with exact minor-unit money arithmetic, household
scoping enforced in the data-access layer, and mandatory unit tests for money math, splits,
amortization, recurrence, balances, and scoping.

## Technical Context

**Language/Version**: TypeScript 5.9 (strict), Node.js 22 LTS

**Primary Dependencies**: Next.js 15 (App Router, React 19), Drizzle ORM + drizzle-kit,
better-sqlite3, Zod, decimal.js, date-fns, Recharts, Tailwind CSS 4, Nodemailer,
@node-rs/argon2, Vitest

**Storage**: SQLite single file (WAL mode) in a mounted data directory; schema managed only by
committed drizzle-kit migrations

**Testing**: Vitest for unit tests (money, allocation, amortization, recurrence, balances,
household scoping) and integration tests (route handlers with in-memory SQLite); optional
Playwright smoke test for the invite-to-dashboard path

**Target Platform**: Linux container (single process), modern mobile and desktop browsers

**Project Type**: Single-project web application (monolith)

**Performance Goals**: Dashboard renders charts and totals in under 2 seconds for 5 members and
5,000 expenses (p95), expense save round-trip under 1 second, member list under 300 ms

**Constraints**: No external services beyond optional SMTP; exact minor-unit arithmetic; SQLite
single-writer with WAL; invite links must work when email delivery is unavailable; all data
extractable via CSV and database copy

**Scale/Scope**: Up to 10 households per deployment, up to 20 members per household, 100,000
expenses, 1,000 mortgage installments per mortgage, 9 screens

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Status |
|---|---|---|
| I. Monolith-First Simplicity | One deployable Next.js app; no extra services or packages | PASS — single app, SQLite only, no queue/cache |
| II. Household Data Isolation and Privacy | Household scoping enforced in the data-access layer, tested; self-hosted, no third-party telemetry | PASS — repositories require `householdId` from the session; scoping tests planned; no external analytics |
| III. Financial Correctness | Minor-unit integers, exact decimal math for rates, deterministic rounding, reproducible output | PASS — integer cents storage, decimal.js for installment math, documented allocation rule |
| IV. Data Ownership and Portability | CSV export + database file export, forward-only migrations, documented backup/restore | PASS — export routes and backup script are in scope |
| V. YAGNI and Incremental Delivery | Every capability maps to a spec requirement; no speculative layers | PASS — no multi-tenancy beyond households, no password reset, no attachments |
| Testing baseline (Workflow) | Unit tests for main functionality must pass before merge | PASS — test plan covers money, splits, amortization, recurrence, balances, scoping, roles |

No violations. Complexity Tracking is intentionally empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-family-expense-management/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/
│   ├── http-api.md      # Phase 1 output
│   └── ui-contracts.md  # Phase 1 output
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 output (/speckit-tasks)
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── layout.tsx
│   ├── page.tsx                        # landing / redirect
│   ├── (public)/
│   │   ├── login/page.tsx
│   │   ├── signup/page.tsx             # create account, then family onboarding
│   │   └── invite/[token]/page.tsx     # invitation acceptance
│   ├── (app)/
│   │   ├── layout.tsx                  # authenticated shell
│   │   ├── dashboard/page.tsx
│   │   ├── expenses/page.tsx
│   │   ├── expenses/new/page.tsx
│   │   ├── expenses/[id]/page.tsx
│   │   ├── recurring/page.tsx
│   │   ├── mortgage/page.tsx
│   │   ├── mortgage/[id]/page.tsx
│   │   ├── members/page.tsx
│   │   └── settings/page.tsx
│   └── api/
│       ├── auth/login/route.ts
│       ├── auth/logout/route.ts
│       ├── families/route.ts
│       ├── invitations/route.ts
│       ├── invitations/[id]/revoke/route.ts
│       ├── members/[id]/route.ts
│       ├── expenses/route.ts
│       ├── expenses/[id]/route.ts
│       ├── recurring/route.ts
│       ├── recurring/[id]/route.ts
│       ├── mortgages/route.ts
│       ├── mortgages/[id]/route.ts
│       ├── mortgages/[id]/schedule/route.ts
│       ├── dashboard/route.ts
│       ├── balances/route.ts
│       ├── export/transactions/route.ts
│       └── export/database/route.ts
├── components/
│   ├── layout/
│   ├── forms/
│   ├── charts/
│   └── ui/
├── lib/
│   ├── money.ts                        # minor-unit parsing/formatting, allocation
│   ├── dates.ts                        # calendar-date and recurrence helpers
│   ├── validation/                     # Zod schemas shared by forms and handlers
│   └── currencies.ts
└── server/
    ├── db/
    │   ├── client.ts
    │   ├── schema.ts
    │   └── migrations/
    ├── repositories/                   # household-scoped data access
    ├── services/                       # auth, invites, expenses, recurring, mortgage, balances, export
    └── auth/                           # session cookies, password hashing, guards

tests/
├── unit/
│   ├── money.test.ts
│   ├── allocation.test.ts
│   ├── amortization.test.ts
│   ├── recurrence.test.ts
│   ├── balances.test.ts
│   └── scoping.test.ts
├── integration/
│   ├── invitations.test.ts
│   ├── members.test.ts
│   ├── expenses.test.ts
│   ├── mortgage.test.ts
│   ├── dashboard.test.ts
│   └── export.test.ts
└── e2e/
    └── invite-to-dashboard.spec.ts     # optional Playwright smoke
```

**Structure Decision**: Single Next.js project. Server logic sits in `src/server` (repositories,
services, auth) with React Server Components and route handlers in `src/app`; shared pure functions
(money, dates, validation) live in `src/lib` so they are unit-testable without a browser. No
`frontend/` + `backend/` split, per Principle I.

## Complexity Tracking

No constitution violations or justified deviations.
