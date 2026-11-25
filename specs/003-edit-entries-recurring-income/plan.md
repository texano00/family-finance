# Implementation Plan: Editing Recorded Entries and Recurring Income

**Branch**: `003-edit-entries-recurring-income` | **Date**: 2026-11-25 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/003-edit-entries-recurring-income/spec.md`

## Summary

Expose in-place editing for one-time expenses and mortgages, add recurring income as a first-class
ledger kind, and make every recalculation deterministic around a single rule: anything dated before
the save date is history and is never rewritten.

The technical approach reuses the existing monolith seams rather than adding new ones:

- **Income** gets its own definition table plus materialized occurrences and shares, mirroring the
  proven recurring-expense shape. Balances, dashboard breakdown, ledger listing, and CSV export are
  extended with explicit unions instead of overloading the `expenses` table with negative amounts
  or a direction flag.
- **Mortgage editing** extends the existing `updateMortgage` service with preconditions, a
  server-computed impact preview, a confirmation gate, and last-editor attribution. Elapsed
  installments are deleted-and-regenerated only from the save date onward.
- **Expense editing** already exists at the service level; the plan adds the missing UI, guards
  against editing derived kinds, attribution, and tests for the replacement semantics.
- **Migrations** ship as one forward-only file (`0003`) that creates the income tables and the
  attribution columns, so schema and dependent code land together per the constitution.

## Technical Context

**Language/Version**: TypeScript 5.9 (strict), Node.js 22 LTS

**Primary Dependencies**: Next.js 15 (App Router, server actions, route handlers), React 19,
Drizzle ORM 0.44 + drizzle-kit, better-sqlite3 12, Zod 3, decimal.js, date-fns, next-intl,
Recharts, Tailwind CSS 4, Vitest 3

**Storage**: SQLite single file (WAL); schema reaches databases only through committed, forward-only
SQL migrations under `src/server/db/migrations`, applied by `src/server/db/migrate.mjs` and replayed
verbatim by the test harness

**Testing**: Vitest unit tests (money, splits, recurrence, amortization, income credits, recalculation
math) and integration tests (services and route handlers against in-memory SQLite);
`npm run typecheck`, `npm run lint`, `npm run check:i18n` as merge gates

**Target Platform**: Linux container, single process; modern desktop and mobile browsers

**Project Type**: Single-project web application (monolith)

**Performance Goals**: mortgage edit save (360-installment term, 10 members, 5,000 ledger rows)
under 3 seconds; expense and income edit save under 1 second; ledger page (50 rows) under 500 ms

**Constraints**: integer minor-unit arithmetic only; save date is the single recalculation boundary;
no per-occurrence overrides; no new runtime dependency; all money figures derived, never cached;
family scoping enforced in the service layer from the session context

**Scale/Scope**: up to 20 members per family, 100,000 ledger rows, 600-installment mortgages;
4 new screens plus 3 edit flows, 3 new tables, 3 additive columns

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Status |
|---|---|---|
| I. Monolith-First Simplicity | One deployable Next.js app; no new runtime services or packages | PASS — new tables and screens live in the existing app; no new dependency, queue, or cache |
| II. Household Data Isolation and Privacy | Scoping from the session in the service layer; last-writer attribution stored, never client-supplied | PASS — every income and edit service takes `familyId` from the session context; cross-family access returns `404`; no third-party calls |
| III. Financial Correctness | Minor-unit integers; exact share allocation; deterministic results | PASS — income credits reuse `computeShares`/`allocateEqual`; recalculation uses decimal.js and integer remainders; balance algebra keeps the zero-sum invariant that `getBalances` already asserts |
| IV. Data Ownership and Portability | CSV export covers all new data; forward-only migration shipped with dependent code | PASS — income rows added to the transactions export with their own kind; migration `0003` ships in the same change; backup/restore unchanged |
| V. YAGNI and Incremental Delivery | No speculative fields, no audit log, no detached occurrences, no effective-date picker | PASS — only fields required by FR-008/FR-018/FR-025/FR-031 are added; each story is shippable alone |
| Workflow: schema changes | Migration reviewed for reversibility and shipped with dependent code | PASS — additive tables/columns; restore-from-backup plan documented in `research.md` |
| Workflow: testing baseline | Unit tests for money, validation, aggregation, scoping must pass; presentation exempt | PASS — test plan covers income algebra, edit guards, recalculation boundaries, export reconciliation, scoping |

No violations. Complexity Tracking is intentionally empty.

### Post-design re-check (after Phase 1)

| Principle | Re-check | Result |
|---|---|---|
| I | Design adds one service (`income`), one export helper, three screens, three tables — all inside the existing app; no new dependency | PASS |
| II | Income and edit services take `familyId` from the session; `income_sources`/`income_shares` carry `family_id` or reach it through a scoped parent; cross-family ids return `404` | PASS |
| III | Credits reuse `computeShares`; recalculation reuses `buildSchedule`; `getBalances` keeps its zero-sum assertion and now covers income | PASS |
| IV | Export includes income rows; `0003` is additive and forward-only with a documented restore plan | PASS |
| V | No audit log, no effective-date picker, no per-occurrence override, no speculative columns; `dashboard.familyTotal` is replaced rather than duplicated | PASS |

Gate result: design is constitution-compliant; proceed to `/speckit-tasks`.

## Project Structure

### Documentation (this feature)

```text
specs/003-edit-entries-recurring-income/
├── plan.md                     # This file
├── research.md                 # Phase 0 output
├── data-model.md               # Phase 1 output
├── quickstart.md               # Phase 1 output
├── contracts/
│   ├── http-api.md             # Phase 1 output
│   ├── ui-contracts.md         # Phase 1 output
│   └── i18n-catalog.md         # Phase 1 output
├── checklists/
│   └── requirements.md
├── spec.md
└── tasks.md                    # Phase 2 output (/speckit-tasks)
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── (app)/
│   │   ├── expenses/
│   │   │   ├── page.tsx                     # edit link per row + kind explanation
│   │   │   └── [id]/page.tsx                # EDIT (one-time only)
│   │   ├── income/
│   │   │   ├── page.tsx                     # CREATE + list definitions
│   │   │   └── [id]/page.tsx                # EDIT + removal confirmation
│   │   ├── mortgage/
│   │   │   ├── page.tsx                     # edit link per row
│   │   │   └── [id]/
│   │   │       ├── page.tsx                 # summary + edit entry point
│   │   │       └── edit/
│   │   │           ├── page.tsx             # EDIT form
│   │   │           └── preview/page.tsx     # impact confirmation
│   │   ├── dashboard/page.tsx               # income kind filter and signed totals
│   │   └── layout.tsx                       # nav: Income
│   ├── actions.ts                           # new edit/create/cancel/confirm actions
│   └── api/
│       ├── expenses/[id]/route.ts           # PATCH guarded to one-time
│       ├── incomes/route.ts                 # NEW: list, create
│       ├── incomes/[id]/route.ts            # NEW: read, edit, cancel
│       ├── mortgages/[id]/route.ts          # PATCH with confirmation gate
│       ├── export/transactions/route.ts     # union income rows
│       └── dashboard/route.ts               # byKind includes income
├── lib/
│   ├── dates.ts                             # todayISO usable as injected boundary
│   └── money.ts                             # unchanged
├── components/
│   └── forms/EditGuardNotice.tsx            # NEW: explains non-editable rows
└── server/
    ├── db/
    │   ├── schema.ts                        # income tables + attribution columns
    │   └── migrations/0003_income_and_edit_attribution.sql   # NEW
    └── services/
        ├── expenses.ts                      # listLedgerEntries union, edit guards
        ├── income.ts                        # NEW: create/list/edit/cancel/preview
        ├── mortgages.ts                     # recalculation + guards + preview
        ├── balances.ts                      # income terms in paid/owed
        ├── dashboard.ts                     # byKind union
        ├── export.ts                        # NEW: shared export query (route + tests)
        └── attribution.ts                   # NEW: last-editor stamp helper (3 call sites)

tests/
├── unit/
│   ├── income.test.ts                       # NEW: credit algebra, remainder, bounds
│   └── mortgage-recalculation.test.ts       # NEW: remaining principal/term, anchors
└── integration/
    ├── expense-edit.test.ts                 # NEW
    ├── income.test.ts                       # NEW
    ├── mortgage-edit.test.ts                # NEW
    ├── ledger.test.ts                       # NEW: listing, filters, export reconciliation
    └── balances.test.ts                     # extended: zero-sum with income
```

**Structure Decision**: keep the existing single-project layout. New behaviour lives in the three
existing service modules (`expenses`, `mortgages`, `balances`) plus one new `income` service;
screens follow the established App Router conventions (`page.tsx` server components, server actions
in `src/app/actions.ts`, JSON route handlers under `src/app/api`). No new folder hierarchy, no
client-side financial logic.

## Complexity Tracking

No constitution violations; no entry required.
