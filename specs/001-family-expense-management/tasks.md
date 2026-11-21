---

description: "Task list for family expense management"
---

# Tasks: Family Expense Management

**Input**: Design documents from `specs/001-family-expense-management/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included for main functionality. The constitution makes unit tests mandatory for money
arithmetic, transaction validation, balance aggregation, household scoping, and recurrence. Write
tests before the matching implementation.

**Organization**: Tasks are grouped by user story; each story is independently testable.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US5)
- Include exact file paths in descriptions

## Path Conventions

- Single project: `src/`, `tests/`, `scripts/` at repository root

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization

- [X] T001 Create `package.json` with scripts (`dev`, `build`, `lint`, `typecheck`, `test`,
  `db:migrate`, `db:generate`, `seed:demo`) and dependencies from the plan
- [X] T002 [P] Create `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `.prettierrc`, and
  `postcss.config.mjs`
- [X] T003 [P] Create `vitest.config.ts` and `tests/setup.ts` (in-memory SQLite helpers)
- [X] T004 [P] Create `.gitignore` and `.env.example` with `DATABASE_PATH`, `SESSION_SECRET`,
  `APP_URL`, optional `SMTP_*`
- [X] T005 [P] Create `src/app/layout.tsx`, `src/app/globals.css`, and `tailwind.config.ts` with the
  base theme
- [X] T006 [P] Create UI primitives in `src/components/ui/` (`button.tsx`, `input.tsx`,
  `field.tsx`, `card.tsx`)
- [X] T007 [P] Implement `src/lib/money.ts` (minor-unit parse/format, largest-remainder allocation)
- [X] T008 [P] Implement `src/lib/dates.ts` (ISO calendar dates, month-end clipping, recurrence)
- [X] T009 [P] Implement `src/lib/currencies.ts` (ISO 4217 minor-unit exponents)

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Data layer, auth, and shared server plumbing

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T010 Create the full Drizzle schema in `src/server/db/schema.ts` (users, sessions, families,
  memberships, invitations, recurring_groups, mortgages, expenses, expense_shares) with the
  constraints from data-model.md
- [X] T011 Create `src/server/db/client.ts` (WAL, foreign keys, busy timeout) and
  `drizzle.config.ts`
- [X] T012 Generate the initial migration under `src/server/db/migrations/` via drizzle-kit
- [X] T013 [P] Implement session primitives in `src/server/auth/session.ts` (signed HttpOnly
  cookie, DB-backed session, sliding expiry, logout revocation)
- [X] T014 [P] Implement password hashing in `src/server/auth/password.ts` (Argon2id)
- [X] T015 [P] Implement request guards in `src/server/auth/guards.ts` (`requireSession`,
  `requireMembership`, `requireAdmin`, household id from session only)
- [X] T016 [P] Implement the error envelope in `src/server/http/errors.ts` (`HttpError`, status and
  code helpers, Zod-to-fields mapping)
- [X] T017 [P] Implement `src/server/repositories/scoped.ts` and the household-scoped repository
  contract (every function takes `householdId` first)
- [X] T018 [P] Implement `src/server/services/balances.ts` aggregation (paid, owed, net, zero-sum
  check) with unit tests in `tests/unit/balances.test.ts`
- [X] T019 Implement the authenticated shell in `src/app/(app)/layout.tsx` (family name, role, nav)
  and the public layout in `src/app/(public)/layout.tsx`
- [X] T020 [P] Add `scripts/seed-demo.ts` for 5 members and 5,000 expenses

**Checkpoint**: Foundation ready; user stories can start.

---

## Phase 3: User Story 1 - Family creation and member onboarding (Priority: P1) 🎯 MVP

**Goal**: Sign up, create a family, invite by email, accept, and get access.

**Independent Test**: Create a family, invite a new email, accept the link, confirm the new member
has access and a second unaccepted invitation grants nothing.

### Tests for User Story 1

- [X] T021 [P] [US1] Integration test signup/login/logout in `tests/integration/auth.test.ts`
- [X] T022 [P] [US1] Integration test family creation and one-family-per-person in
  `tests/integration/families.test.ts`
- [X] T023 [P] [US1] Integration test invitation create/accept/revoke/expiry/duplicate in
  `tests/integration/invitations.test.ts`

### Implementation for User Story 1

- [X] T024 [P] [US1] Implement `src/server/services/auth.ts` (signup, login, logout) and
  `src/app/api/signup/route.ts`, `src/app/api/auth/login/route.ts`,
  `src/app/api/auth/logout/route.ts`
- [X] T025 [US1] Implement `src/server/services/families.ts` and `src/app/api/families/route.ts`
  (creator becomes first admin member)
- [X] T026 [US1] Implement `src/server/services/invitations.ts` (hashed single-use token, 7-day
  expiry, status derivation) and `src/app/api/invitations/route.ts`
- [X] T027 [US1] Implement acceptance in `src/app/(public)/invite/[token]/page.tsx` and
  `src/app/api/invitations/[token]/accept/route.ts`
- [X] T028 [US1] Implement revocation in `src/app/api/invitations/[id]/revoke/route.ts`
- [X] T029 [US1] Implement `src/app/(public)/signup/page.tsx`, `login/page.tsx`, and
  `src/app/(app)/onboarding/page.tsx`
- [X] T030 [US1] Implement the member list API in `src/app/api/members/route.ts` (roles and
  invitation statuses visible to all active members)
- [X] T031 [US1] Implement `src/app/(app)/members/page.tsx` listing active, pending, expired, and
  revoked entries

**Checkpoint**: US1 works independently.

---

## Phase 4: User Story 2 - Roles and member administration (Priority: P2)

**Goal**: Admins manage members; non-admins can do everything else.

**Independent Test**: Promote a member to admin; verify a non-admin is refused every
user-management action; verify the last admin cannot be demoted or removed.

### Tests for User Story 2

- [X] T032 [P] [US2] Integration test promotion, demotion, removal, session invalidation, last-admin
  guard, and 403 for non-admins in `tests/integration/members.test.ts`

### Implementation for User Story 2

- [X] T033 [US2] Implement role change and removal in
  `src/app/api/members/[id]/route.ts` (PATCH/DELETE) with the last-admin guard in a transaction
- [X] T034 [US2] Delete the removed member's sessions in `src/server/auth/session.ts`
- [X] T035 [US2] Add admin-only controls to `src/app/(app)/members/page.tsx` (absent for
  non-admins) and a read-only explanation
- [X] T036 [US2] Enforce `requireAdmin` on every invitation and member mutation and return
  `403 ADMIN_ONLY` with no state change

**Checkpoint**: US1 and US2 both pass independently.

---

## Phase 5: User Story 3 - One-time and recurring generic expenses (Priority: P3)

**Goal**: Record one-time and recurring expenses with equal or custom splits; balances stay exact.

**Independent Test**: Record an expense paid by A shared by three; verify shares and net balances;
create a monthly recurring expense and verify occurrence count and future-only edits.

### Tests for User Story 3

- [X] T037 [P] [US3] Unit test allocation (equal remainder, custom amounts, percentages, sum
  equality) in `tests/unit/allocation.test.ts`
- [X] T038 [P] [US3] Unit test recurrence (inclusive end, month-end clipping, no drift, future-only
  regeneration) in `tests/unit/recurrence.test.ts`
- [X] T039 [P] [US3] Integration test expense CRUD, split validation, and balance recomputation in
  `tests/integration/expenses.test.ts`
- [X] T040 [P] [US3] Integration test recurring create/edit/cancel semantics in
  `tests/integration/recurring.test.ts`

### Implementation for User Story 3

- [X] T041 [P] [US3] Implement split computation in `src/server/services/splits.ts` (equal,
  amounts, percentages) using `src/lib/money.ts`
- [X] T042 [P] [US3] Implement occurrence generation in `src/server/services/recurrence.ts` using
  `src/lib/dates.ts`
- [X] T043 [US3] Implement `src/server/services/expenses.ts` (create/update/delete with shares in a
  transaction, participant validation)
- [X] T044 [US3] Implement `src/app/api/expenses/route.ts` and
  `src/app/api/expenses/[id]/route.ts`
- [X] T045 [US3] Implement `src/server/services/recurring.ts` (materialize on create, regenerate
  future on edit, cancel) and `src/app/api/recurring/route.ts`,
  `src/app/api/recurring/[id]/route.ts`
- [X] T046 [US3] Implement `src/app/(app)/expenses/page.tsx` with list, filters, and pagination
- [X] T047 [US3] Implement `src/app/(app)/expenses/new/page.tsx` and `expenses/[id]/page.tsx` with
  live split preview and validation
- [X] T048 [US3] Implement `src/app/(app)/recurring/page.tsx` with create/edit/cancel and the
  regenerated-occurrence warning

**Checkpoint**: US3 works independently and balances satisfy INV-1/INV-2.

---

## Phase 6: User Story 4 - Mortgage expense (Priority: P4)

**Goal**: Mortgage with TAEG, French/Italian plans, and a principal-only or total-cost basis.

**Independent Test**: Create a 100,000 mortgage with 60,000 interest; verify shared obligation is
100,000 or 160,000 per basis while payer outlay stays 160,000; both plans reconcile principal.

### Tests for User Story 4

- [X] T049 [P] [US4] Unit test amortization (French and Italian, zero TAEG, final residual,
  effective-rate conversion) in `tests/unit/amortization.test.ts`
- [X] T050 [P] [US4] Integration test mortgage create, schedule totals, basis switch, and
  future-only regeneration in `tests/integration/mortgage.test.ts`

### Implementation for User Story 4

- [X] T051 [US4] Implement `src/server/services/amortization.ts` (TAEG → monthly rate, French and
  Italian schedules, residual absorption, basis-aware shared amounts)
- [X] T052 [US4] Implement `src/server/services/mortgages.ts` (create with installment expenses,
  payer outlay, schedule query, future-only regeneration, cancel)
- [X] T053 [US4] Implement `src/app/api/mortgages/route.ts`,
  `src/app/api/mortgages/[id]/route.ts`, and `src/app/api/mortgages/[id]/schedule/route.ts`
- [X] T054 [US4] Implement `src/app/(app)/mortgage/page.tsx` with the list and creation form
  (plan, basis, live preview, recurring fallback link)
- [X] T055 [US4] Implement `src/app/(app)/mortgage/[id]/page.tsx` with the installment table,
  per-member shares, remaining principal, and outlay difference

**Checkpoint**: US4 works independently.

---

## Phase 7: User Story 5 - Balance dashboard (Priority: P5)

**Goal**: Charts show paid vs owed and net balances that match the ledger exactly.

**Independent Test**: With A paying more than their share, the chart shows A in credit and the
others in debt by ledger amounts, summing to zero; filters match the ledger.

### Tests for User Story 5

- [X] T056 [P] [US5] Integration test dashboard filters, totals, and zero-sum consistency in
  `tests/integration/dashboard.test.ts`

### Implementation for User Story 5

- [X] T057 [US5] Implement `src/server/services/dashboard.ts` (per-member aggregates by period and
  kind, single source for charts)
- [X] T058 [US5] Implement `src/app/api/dashboard/route.ts` and `src/app/api/balances/route.ts`
- [X] T059 [US5] Implement `src/components/charts/BalanceCharts.tsx` (paid vs owed, net balance,
  accessible table equivalents)
- [X] T060 [US5] Implement `src/app/(app)/dashboard/page.tsx` with filters, summary cards, and
  empty/loading/error states

**Checkpoint**: All five stories independently functional.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T061 [P] Implement CSV export in `src/app/api/export/transactions/route.ts`
- [X] T062 [P] Implement database export in `src/app/api/export/database/route.ts` (online backup)
- [X] T063 [P] Implement `scripts/backup-db.js` writing timestamped copies to `data/backups/`
- [X] T064 [P] Add settings page with export buttons in `src/app/(app)/settings/page.tsx`
- [X] T065 [P] Add household scoping test proving cross-family reads and writes return 404 in
  `tests/unit/scoping.test.ts`
- [X] T066 Update `README.md` with run, migrate, test, and backup commands
- [ ] T067 Run `quickstart.md` scenarios for stories 1–5 and fix drift
- [X] T068 Final gate: lint, typecheck, full test suite, and production build pass

---

## Dependencies & Execution Order

### Phase Dependencies

- Setup → Foundational → US1 → US2 → US3 → US4 → US5 → Polish
- US2 depends on US1 (membership and session exist)
- US3 depends on Foundational only; US4 and US5 depend on US3's expense ledger

### Parallel Opportunities

- T002–T009, T013–T018 run in parallel within their phases
- US3 unit tests T037–T038 run in parallel; recurring and splits implementations T041–T042 run in
  parallel
- US4 amortization (T051) can start once T007 money helpers exist
- Export tasks T061–T063 run in parallel

## Implementation Strategy

1. Phases 1–2 first; verify `npm run typecheck` and `npm test` on the foundation
2. US1 and US2 deliver a usable invite-only family
3. US3 delivers the core ledger; validate zero-sum balances
4. US4 and US5 complete the product
5. Polish and final gates
