# Tasks: Editing Recorded Entries and Recurring Income

**Input**: Design documents from `specs/003-edit-entries-recurring-income/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md),
`.specify/memory/constitution.md`

**Tests**: REQUIRED. The project constitution makes unit tests for money math, validation,
aggregation, and scoping a merge gate, so test tasks are included and must fail before the matching
implementation task.

**Organization**: Tasks are grouped by user story so each story is independently implementable,
testable, and shippable.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: US1 (expense editing), US2 (recurring income), US3 (mortgage editing)
- Every task names the exact file it touches

## Path Conventions

Single-project Next.js application: `src/` and `tests/` at the repository root, as recorded in
`plan.md` → "Source Code".

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm a green baseline before touching behaviour and land the shared error catalogue.

- [ ] T001 Run `npm run typecheck`, `npm run lint`, and `npm test` from `package.json` and record the green baseline; stop and fix if any gate is already red
- [ ] T002 [P] Add the seven new codes to `messages/en.json` and `messages/it.json` under `errors`: `KIND_NOT_EDITABLE`, `CONFIRMATION_REQUIRED`, `PRINCIPAL_BELOW_REPAID`, `TERM_BELOW_ELAPSED`, `NO_FUTURE_INSTALLMENTS`, `NO_BENEFICIARIES`, `INVALID_SPLIT_VALUES`, with the English/Italian text from `contracts/i18n-catalog.md`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema, migration, and shared helpers that every story needs.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [ ] T003 Add `incomeSources`, `incomeOccurrences`, and `incomeShares` table definitions plus the nullable `updatedByMembershipId` column on `expenses` and `mortgages` in `src/server/db/schema.ts`, matching the column names, CHECK values (`split_mode IN ('equal','amounts','percentages')`, `frequency IN ('weekly','monthly','yearly')`, `amount_minor > 0`, `share_minor >= 0`) and unique indexes in `data-model.md`
- [ ] T004 [P] Create `src/server/db/migrations/0003_income_and_edit_attribution.sql` with the three `CREATE TABLE` statements, the two `ALTER TABLE ... ADD COLUMN updated_by_membership_id TEXT REFERENCES memberships(id)`, `UNIQUE(income_occurrences.source_id, occurrence_date)`, `UNIQUE(income_shares.occurrence_id, membership_id)`, and the indexes `income_sources(family_id)`, `income_occurrences(family_id, occurrence_date)`, `income_shares(membership_id)`; forward-only, no down migration
- [ ] T005 [P] Create `src/server/services/attribution.ts` exporting a helper that stamps `updated_by_membership_id`/`updated_at` from the session membership and resolves a last-modified display record (`membershipId`, `displayName`, `updatedAt`) falling back to `created_by_membership_id` + `created_at` for legacy rows
- [ ] T006 [P] Extend `tests/factory.ts` with an income-source seed helper (source + occurrences + shares) reused by `tests/integration/income.test.ts`, `tests/integration/ledger.test.ts`, and `tests/integration/balances.test.ts`
- [ ] T007 Verify `tests/setup.ts` replays the new migration unchanged and that `npm test` still passes with the schema additions

**Checkpoint**: Schema and helpers available; user stories can now proceed independently.

---

## Phase 3: User Story 1 - Correct a one-time expense (Priority: P1) 🎯 MVP

**Goal**: A member opens a recorded one-time expense, changes description, amount, date, payer,
participants, or split, saves, and every member sees corrected ledger, balances, and dashboard
figures with no stale share.

**Independent Test**: Create a 90.00 expense paid by A shared by A/B/C, edit it to 120.00 paid by
B, and verify 40.00 shares, no residual share, and balances identical to a freshly created 120.00
expense (spec US1, quickstart Scenario 1).

### Tests for User Story 1

- [ ] T008 [P] [US1] Write `tests/integration/expense-edit.test.ts` asserting: description-only edit leaves totals untouched; amount/payer/participant edit replaces shares and matches a fresh equivalent entry; invalid splits and inactive participants are refused with the stored row unchanged; `kind != 'one_time'` returns `409 KIND_NOT_EDITABLE` for `recurring`, `mortgage_installment`, and `income`; `updated_by_membership_id` is stamped (FR-001–FR-007, FR-030)

### Implementation for User Story 1

- [ ] T009 [US1] Guard `updateExpense` and `deleteExpense` in `src/server/services/expenses.ts` so only `kind = 'one_time'` is mutable (`409 KIND_NOT_EDITABLE` with `editHint`), and stamp the editor through `src/server/services/attribution.ts` inside the existing transaction
- [ ] T010 [US1] Extend `getExpense` in `src/server/services/expenses.ts` to return `updatedBy` and `updatedAt`, and surface them from `src/app/api/expenses/[id]/route.ts` (GET) while keeping PATCH/DELETE responses contract-compatible
- [ ] T011 [P] [US1] Create `src/components/forms/EditGuardNotice.tsx` rendering the "not editable here" notice with the correct destination link (`/recurring`, `/mortgage/[id]`, `/income/[id]`) driven by `editHint`
- [ ] T012 [US1] Add `updateExpenseAction` in `src/app/actions.ts` reusing the existing `expensePayload` form parser, redirecting to `/expenses` on success and back to `/expenses/[id]?error=<CODE>` on failure
- [ ] T013 [US1] Create `src/app/(app)/expenses/[id]/page.tsx`: prefilled edit form (description, amount, date, payer, participants, split mode, per-member values), error banner, last-modified line, guard notice for non-one-time kinds, `notFound()` for unknown or other-family ids
- [ ] T014 [US1] Add row actions to `src/app/(app)/expenses/page.tsx` (`Edit` for `one_time`, `Edit series` link for `recurring`, muted "Managed by the mortgage" note for `mortgage_installment`) and add the `expenseEdit.*`/`expenses.edit|editSeries|managedByMortgage|lastModified` keys to both catalogs
- [ ] T015 [US1] Run `npx vitest run tests/integration/expense-edit.test.ts` and `npm run check:i18n`, then verify quickstart Scenario 1 manually

**Checkpoint**: US1 fully functional and independently demonstrable (MVP).

---

## Phase 4: User Story 2 - Recurring income and its modification (Priority: P2)

**Goal**: A member records a recurring income (e.g. universal child allowance) with receiver,
beneficiaries, split, frequency, and window; occurrences land in the unified ledger and balances;
edits apply from the save date onward with an explicit impact confirmation.

**Independent Test**: Record a 300.00 monthly income January→December, confirm 12 occurrences and
the +100/+100/−200 balance effect, edit the amount, and confirm elapsed occurrences keep 300.00
(spec US2, quickstart Scenarios 2, 3, 6).

### Tests for User Story 2

- [ ] T016 [P] [US2] Write `tests/unit/income.test.ts` covering credit allocation for equal/amounts/percentages splits, remainder rule, receiver outside the beneficiary list, receiver also a beneficiary, and `NO_BENEFICIARIES`/`SHARE_SUM_MISMATCH`/`NEGATIVE_SHARE` rejections
- [ ] T017 [P] [US2] Write `tests/integration/income.test.ts` covering create with inclusive window, edit with an injected save date (elapsed untouched, future regenerated), end-date truncation, cancellation leaving elapsed occurrences, `409 CONFIRMATION_REQUIRED` payloads, `409 CANCELED`, and cross-family `404`
- [ ] T018 [US2] Write `tests/integration/ledger.test.ts` covering the unified listing (income included and filterable), kind filters, and CSV export rows with `kind=income` reconciling with balances

### Implementation for User Story 2

- [ ] T019 [US2] Implement `src/server/services/income.ts`: Zod input schema (description 1–200 chars, `amountMinor` int > 0, active receiver/beneficiaries, frequency enum, ISO dates, end ≥ start), `createIncome`, `listIncomes`, `getIncome`, `previewIncomeUpdate`, `updateIncome` (regenerate only `occurrence_date >= today`, injected `today` parameter), `cancelIncome` (remove future occurrences, set `canceled_at`), persisting `split_mode` + `split_values_json`, and stamping attribution
- [ ] T020 [US2] Extend `src/server/services/balances.ts` so `paid` subtracts income received by the receiver and `owed` subtracts income shares, keeping the `BALANCE_INVARIANT_VIOLATED` assertion, and extend `tests/integration/balances.test.ts` with an income case including a removed receiver
- [ ] T021 [US2] Extend `src/server/services/dashboard.ts` `byKind` with income as a negative signed amount and update `src/app/api/dashboard/route.ts` and `src/app/(app)/dashboard/page.tsx` (Income filter option, `dashboard.familyNet` label, paid-amount hint)
- [ ] T022 [US2] Rename `listExpenses` to `listLedgerEntries` in `src/server/services/expenses.ts`, union `income_occurrences` + `income_shares` as `kind='income'`, and update the call sites in `src/app/(app)/expenses/page.tsx` and `tests/integration/expenses.test.ts`
- [ ] T023 [P] [US2] Create `src/server/services/export.ts` with the shared transactions query (expense rows plus income rows: positive amount, receiver as payer, credited share) and use it from `src/app/api/export/transactions/route.ts`
- [ ] T024 [P] [US2] Create `src/app/api/incomes/route.ts` (GET list, POST create → `201 { source, occurrencesCreated }`) and `src/app/api/incomes/[id]/route.ts` (GET, PATCH with `confirm: true` gate and impact payload, DELETE with `?confirm=true`), all scoped by the session family
- [ ] T025 [P] [US2] Add `createIncomeAction`, `updateIncomeAction`, and `cancelIncomeAction` in `src/app/actions.ts`, mapping `CONFIRMATION_REQUIRED` to the confirmation step rather than an error banner
- [ ] T026 [P] [US2] Create `src/app/(app)/income/page.tsx` (definitions table, create form, edit/cancel actions, empty state) and `src/app/(app)/income/[id]/page.tsx` (prefilled edit form plus impact confirmation block for create/regenerate/remove counts)
- [ ] T027 [US2] Add the Income nav item to `src/app/(app)/layout.tsx`, the income badge and Income filter option to `src/app/(app)/expenses/page.tsx`, and the `income.*`, `expenses.income|editIncome`, `dashboard.income|paidHint` keys to both catalogs
- [ ] T028 [US2] Run `npx vitest run tests/unit/income.test.ts tests/integration/income.test.ts tests/integration/ledger.test.ts` and quickstart Scenarios 2, 3, and 6 manually

**Checkpoint**: US1 and US2 both work independently; income visible in ledger, balances, dashboard, export.

---

## Phase 5: User Story 3 - Edit a mortgage and recalculate the plan (Priority: P3)

**Goal**: A member edits principal, rate, term, plan, basis, dates, payer, or participants; elapsed
installments stay frozen; the remaining plan is regenerated from the save date after an explicit
impact confirmation.

**Independent Test**: Create a 120,000.00 French mortgage over 120 months, reach 12 elapsed
installments, change the TAEG, and verify elapsed rows are identical, regenerated principal parts
sum to the remaining principal, numbering continues at 13, and the preview equals the stored result
(spec US3, quickstart Scenarios 4, 5).

### Tests for User Story 3

- [ ] T029 [P] [US3] Write `tests/unit/mortgage-recalculation.test.ts` for remaining-principal/remaining-term derivation, first regenerated due date anchored at `addMonthsClipped(firstDueDate, elapsedCount)`, and guard predicates (`PRINCIPAL_BELOW_REPAID`, `TERM_BELOW_ELAPSED`, `NO_FUTURE_INSTALLMENTS`)
- [ ] T030 [P] [US3] Write `tests/integration/mortgage-edit.test.ts` asserting elapsed installments are unchanged field-by-field, regenerated numbering is continuous, refusals leave the schedule untouched, the impact payload matches the stored schedule, and attribution is stamped

### Implementation for User Story 3

- [ ] T031 [US3] Rewrite `updateMortgage` in `src/server/services/mortgages.ts`: load scoped mortgage, refuse canceled, compute elapsed principal/interest/count, run guards before any write, derive `remainingPrincipal`/`remainingTerm`/`firstDueDate`, regenerate with `buildSchedule`, delete only `date >= today`, renumber from `elapsedCount + 1`, update `computed_interest_minor`/`computed_total_minor` and attribution in one transaction
- [ ] T032 [US3] Add `previewMortgageUpdate` to `src/server/services/mortgages.ts` returning the impact object from `contracts/http-api.md` without writing, and reuse it inside `updateMortgage` so preview and stored result cannot diverge
- [ ] T033 [US3] Add the `confirm: true` gate to `src/app/api/mortgages/[id]/route.ts` (respond `409 CONFIRMATION_REQUIRED` with the impact) and expose `updatedBy`/`updatedAt` from `src/app/api/mortgages/[id]/schedule/route.ts`
- [ ] T034 [P] [US3] Add `previewMortgageEditAction` and `updateMortgageAction` in `src/app/actions.ts`, carrying the edited values through hidden fields between preview and save
- [ ] T035 [P] [US3] Create `src/app/(app)/mortgage/[id]/edit/page.tsx` (prefilled form posting to the preview) and `src/app/(app)/mortgage/[id]/edit/preview/page.tsx` (impact card, confirm/back, refusals rendered without a save button)
- [ ] T036 [US3] Add the Edit mortgage button and last-modified line to `src/app/(app)/mortgage/page.tsx` and `src/app/(app)/mortgage/[id]/page.tsx`, and the `mortgage.edit|lastModified`, `mortgageEdit.*` keys to both catalogs
- [ ] T037 [US3] Run `npx vitest run tests/unit/mortgage-recalculation.test.ts tests/integration/mortgage-edit.test.ts` and quickstart Scenarios 4 and 5 manually

**Checkpoint**: All three stories independently functional.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [ ] T038 [P] Remove `dashboard.familyTotal` from `messages/en.json` and `messages/it.json` now that `dashboard.familyNet` replaced it, and confirm no reference remains in `src/app/(app)/dashboard/page.tsx`
- [ ] T039 [P] Update the export description in `docs/deployment.md` and `README.md` where exported columns and available kinds are listed, mentioning income rows
- [ ] T040 [P] Audit new services for family scoping (`src/server/services/income.ts`, `src/server/services/mortgages.ts`, `src/server/services/expenses.ts`) and add a cross-family `404` assertion to every new integration test file
- [ ] T041 Run the full gate set from `package.json`: `npm run typecheck`, `npm run lint`, `npm run check:i18n`, `npm test`, `npm run build`
- [ ] T042 Execute every scenario in `specs/003-edit-entries-recurring-income/quickstart.md` against a scratch `DATABASE_PATH` database and record the results in the pull request description

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: starts immediately; T002 is independent of T001
- **Foundational (Phase 2)**: T003 → T004 → T007; T005 and T006 can run alongside after T003
- **User Stories (Phase 3–5)**: all require Phase 2 completion; then they can run in parallel
- **Polish (Phase 6)**: requires the stories being shipped to be complete

### User Story Dependencies

- **US1 (P1)**: independent after Foundational
- **US2 (P2)**: independent after Foundational. Shares `src/app/(app)/expenses/page.tsx` with US1 (T014
  adds row actions, T022/T027 add the union and the income filter) — apply US2's page edits after
  US1's or rebase carefully. BALANCE union (T020) is US2-only because income tables are empty until
  then.
- **US3 (P3)**: independent after Foundational; shares only `src/app/actions.ts` and the message
  catalogs with US1/US2 (append-only edits)

### Within Each User Story

- Test tasks first and failing
- Service before route/page
- Validation and refusal paths before the happy path wiring
- Story validated independently before starting the next priority

---

## Parallel Example: User Story 2

```bash
# Tests can be written together:
Task: "Write tests/unit/income.test.ts"
Task: "Write tests/integration/income.test.ts"
Task: "Write tests/integration/ledger.test.ts"

# After T019–T022 land, these touch different files and can run together:
Task: "Create src/server/services/export.ts"
Task: "Create src/app/api/incomes/route.ts and src/app/api/incomes/[id]/route.ts"
Task: "Add income actions in src/app/actions.ts"
Task: "Create src/app/(app)/income/page.tsx and src/app/(app)/income/[id]/page.tsx"
```

## Parallel Example: User Story 3

```bash
Task: "Write tests/unit/mortgage-recalculation.test.ts"
Task: "Write tests/integration/mortgage-edit.test.ts"

# After T031–T033:
Task: "Add preview/save actions in src/app/actions.ts"
Task: "Create src/app/(app)/mortgage/[id]/edit/page.tsx and .../preview/page.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 → Phase 2 (blocking)
2. Phase 3 (US1) → run `tests/integration/expense-edit.test.ts` → manual quickstart Scenario 1
3. Ship/demo: expense correction works end to end with attribution and guards

### Incremental Delivery

1. Foundation ready (schema + migration + attribution helper)
2. US1 → validate → ship (MVP)
3. US2 → validate (balances zero-sum with income, export reconciliation) → ship
4. US3 → validate (frozen elapsed installments, preview equals stored) → ship
5. Polish: i18n cleanup, docs, scoping audit, full gates, quickstart run

### Parallel Team Strategy

After Phase 2: one developer per story. US2 and US3 both append to `src/app/actions.ts` and the two
message catalogs, so keep those edits small and rebase frequently.

---

## Notes

- `[P]` marks tasks that touch different files and depend on no incomplete task
- Test tasks are mandatory under the project constitution, not optional
- Every refusal path must assert "nothing was stored"
- Commit after each task or logical group; stop at each checkpoint to validate independently
