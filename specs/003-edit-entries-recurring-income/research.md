# Research: Editing Recorded Entries and Recurring Income

**Date**: 2026-11-25 | **Plan**: [plan.md](./plan.md) | **Spec**: [spec.md](./spec.md)

All open points from the spec's Clarifications section are treated as decided inputs. This document
records the engineering decisions needed to implement them, with the alternatives that were
rejected.

---

## R1. Where income lives in the data model

**Decision**: Add dedicated tables `income_sources`, `income_occurrences`, `income_shares` and keep
the `expenses` table expense-only. Unify reads (balances, dashboard breakdown, ledger listing, CSV
export) with explicit `UNION ALL` queries.

**Rationale**: The `expenses` table carries invariants that income would violate: `amount_minor > 0`,
`payer_outlay_minor`, installment columns, `UNIQUE(recurring_group_id, expense_date)`,
`UNIQUE(mortgage_id, installment_index)`, and a `kind` set that every filter, chart, and export
already understands as "cost". Storing income as negative expense rows would make `SUM(amount_minor)`
silently mix signs, break the dashboard total, and force a rewrite of the expense write path and its
tests. A `direction` column would require a destructive backfill of the highest-volume table plus
changes to mortgage generation. Dedicated tables keep writes typed and safe and confine the union to
four read sites that already use hand-written SQL.

**Alternatives considered**:

- *Negative amounts in `expenses`* — reuses balance SQL unchanged but breaks positivity, rounding
  assumptions, the dashboard total, the CSV consumer contract, and `assertExactSum` expectations.
- *`direction` column on `expenses`* — one table, but a breaking rename/backfill, new CHECK
  constraints on every existing index, and mortgage/recurring generators must pass the flag.
- *A SQL `VIEW` over both tables* — a read seam with only one consumer family (services already
  share helpers), so it adds indirection without removing code.

**Consequence**: the ledger kind set becomes `one_time`, `recurring`, `mortgage_installment`,
`income`. Kind strings are stored, not enumerated in SQL constraints, matching current behaviour.

---

## R2. Balance algebra for income (zero-sum proof)

**Decision**: An income occurrence of amount $A$ received by member $R$ with beneficiary shares
$s_i$ ($\sum_i s_i = A$) contributes:

- receiver's paid contribution: $-A$
- beneficiary's owed contribution: $-s_i$

with `net = paid - owed`, and `getBalances` keeps asserting `Σ net = 0`.

**Proof**: $\sum_i \text{net}_i = (\sum_i -s_i) - (-A) + \dots$. Concretely, for the non-receiver
beneficiaries the change is $0 - (-s_i) = +s_i$; for the receiver (also a beneficiary) it is
$-A - (-s_R) = -(A - s_R)$. Summing all changes: $\sum_i s_i - A = 0$.

**Worked example** (spec US2 scenario 7): income 300.00 received by A, split equally A/B/C:
B and C each become $+100.00$, A becomes $+100.00 - 300.00 = -200.00$, total $0$.

**Rationale**: `getBalances` and `getDashboard` already derive everything from paid/owed and assert
the zero-sum invariant, so extending the two aggregations keeps a single code path and preserves the
existing invariant test. The receiver-as-custodian reading matches the accepted clarification.

**Alternatives considered**:

- *Informational totals only* — rejected in clarification: the household picture would stay incomplete.
- *Credit only the receiver* — no sharing among beneficiaries; contradicts the accepted answer.
- *A separate "income balance" surface* — duplicates aggregation logic and breaks FR-027.

**Impact on existing readers**: `paidMinor` can now be negative for a member who only receives
income. The dashboard and balances table must render signed amounts (already formatted with
`formatMoney`) and the UI copy must say "paid" means net contribution, including income received.

---

## R3. The recalculation boundary

**Decision**: The boundary is the save date, computed once per operation with `todayISO()` and
passed as an explicit parameter into services that need it. Entries with `date < today` are
elapsed (frozen); entries with `date >= today` are recalculated. No user-chosen effective date.

**Rationale**: `updateRecurring` already deletes `date >= today` and `updateMortgage` already treats
`date < today` as past, so this is the existing de facto rule promoted to a contract. Injecting the
date keeps tests deterministic without wall-clock control, satisfying Principle III.

**Alternatives considered**: user-selected effective date (extra state, two recalculation paths,
rejected in clarification); clock time instead of calendar date (never reproducible in tests).

---

## R4. Mortgage edit algorithm

**Decision**:

1. Load the mortgage scoped by `family_id`; refuse when `canceled_at` is set (`409 CANCELED`).
2. Read elapsed installments (`expense_date < today`) and compute
   $P_{elapsed} = \sum principal\_part$, $i_{elapsed}$, $n_{elapsed} = count$.
3. Guards, checked before any write:
   - `TERM_BELOW_ELAPSED` when `termMonths < n_elapsed`;
   - `PRINCIPAL_BELOW_REPAID` when `principalMinor - P_elapsed <= 0`;
   - `NO_FUTURE_INSTALLMENTS` when `termMonths - n_elapsed < 1` **and** the edit changes any
     plan-affecting field;
   - `PARTICIPANT_NOT_ACTIVE` for payer/participants; `SHARE_SUM_MISMATCH`/`NEGATIVE_SHARE` from
     `computeShares`.
4. Remaining principal $P_r = principal - P_{elapsed}$; remaining term $T_r = term - n_{elapsed}$;
   first regenerated due date $d_0 = \text{addMonthsClipped}(firstDueDate, n_{elapsed})$.
5. Build the schedule with `buildSchedule({ principalMinor: P_r, taegBp, termMonths: T_r,
   firstDueDate: d_0, plan })`; number rows from $n_{elapsed}+1$.
6. In one transaction: delete installments with `date >= today`; insert regenerated rows; update the
   mortgage row (conditions, `computed_interest_minor = i_elapsed + i_future`,
   `computed_total_minor = principal + interest`, `updated_by_membership_id`, `updated_at`).

This preserves FR-019/FR-020 exactly: elapsed rows are never touched, principal parts of regenerated
rows sum to $P_r$ by construction (the last row absorbs the remainder), numbering stays continuous,
and the due-date grid anchors on the edited first due date plus the elapsed count.

**Rationale**: reuses the already-tested schedule builder and the existing delete/insert pattern;
guards run before the transaction so refusals cannot leave partial state; $P_r$ derivation makes a
principal change behave like a renegotiation without restating history.

**Alternatives considered**: full restatement (rejected in clarification); recomputing from the
original schedule rather than the remaining principal (double-counts repaid principal when the
principal changes); keeping the old first due date (silently ignores the edited anchor).

---

## R5. Confirmation protocol for impactful saves

**Decision**: The editing endpoints own the impact math. `PATCH /api/mortgages/[id]` and
`PATCH /api/incomes/[id]` accept an optional `confirm: true`. Without it, when the save would
regenerate or remove future rows, they respond `409 CONFIRMATION_REQUIRED` with the impact payload
(no writes). With it, they persist and return the applied impact. The UI renders a preview step
between form submit and save for the same flows.

**Rationale**: one server implementation of the numbers keeps the preview and the stored result
identical by construction (SC-012) and keeps financial math out of components. It also works for
both form actions and the JSON API without a second preview endpoint.

**Alternatives considered**: duplicate impact math in the client (drift, violates single source);
`GET` preview endpoints carrying the edited values in query strings (leaks long payloads and
duplicates the schema); trusting the client's confirmation flag alone (no protection for API users).

**Impact payload shape** (both endpoints): `{ impact: { installmentsRegenerated | occurrencesCreated |
occurrencesRemoved, firstNewDueDate, installmentMinor, remainingPrincipalMinor, futureInterestMinor,
totalInterestMinor, totalCostMinor } }`. Server actions catch `CONFIRMATION_REQUIRED`, re-render the
preview page from the submitted `FormData`, and the confirm button carries a hidden `confirm=1`.

---

## R6. Attribution of the last edit

**Decision**: Add nullable `updated_by_membership_id` to `expenses`, `mortgages`, and
`income_sources`, written from the session membership on every create and edit. Display shows
"last modified by X at T"; legacy rows fall back to the creator and creation time.

**Rationale**: FR-005/FR-025 require visible attribution, and a single nullable column per record is
the smallest change that satisfies it. `created_by_membership_id` already exists on `expenses`,
which proves the pattern.

**Alternatives considered**: an `audit_log` table (no requirement for full history, YAGNI); deriving
from `updated_at` only (no actor).

---

## R7. Unified ledger reads: listing, dashboard, export

**Decision**:

- Rename `listExpenses` to `listLedgerEntries`, unioning income occurrences as `kind = 'income'`
  with credited shares; keep `createExpense`/`updateExpense`/`deleteExpense` expense-only and add a
  `KIND_NOT_EDITABLE` guard so income rows cannot be mutated through the expense path.
- `GET /api/expenses` keeps its path (no API churn) but returns ledger entries, `kind=income`
  included and filterable.
- Dashboard `byKind` returns income occurrences with a **negative** signed amount, so the existing
  "family total" (sum of `byKind`) becomes a net cash-flow figure without new chart code.
- Transactions export adds a branch producing the same columns for income: `date, kind=income,
  description, amount (positive), currency, payer=receiver, participant=beneficiary, share=credit`.
  Sign is implied by `kind`, so consumers reconcile by kind (SC-014).

**Rationale**: keeps one list, one filter, one export, and one balance source; the kind vocabulary
already drives highlighting and filters.

**Alternatives considered**: separate income page listing only definitions (still needed for
editing) with a separate transaction list (two places to look, contradicts FR-010's ledger);
negative export amounts (ambiguous for consumers, and `amount_minor` stays positive everywhere else).

---

## R8. Expense editing guards

**Decision**: `PATCH /api/expenses/[id]` and the edit page allow only `kind = 'one_time'`; other
kinds return `409 KIND_NOT_EDITABLE` accompanied by the explanation of where to edit (series page or
mortgage page). Editing replaces shares in the same transaction and recomputes nothing else
(balances are derived).

**Rationale**: satisfies FR-030 while keeping one mutation path per kind; the existing service
already deletes and reinserts shares, so semantics are already "replace".

**Alternatives considered**: a generic ledger edit endpoint with per-kind branching (three times the
surface for no extra user value).

---

## R9. Migration and rollback strategy

**Decision**: one additive migration `0003_income_and_edit_attribution.sql`:
`CREATE TABLE income_sources`, `CREATE TABLE income_occurrences`,
`CREATE TABLE income_shares`, three `ALTER TABLE ... ADD COLUMN updated_by_membership_id TEXT
REFERENCES memberships(id)`, plus indexes `income_occurrences(family_id, occurrence_date)`,
`income_sources(family_id)`, `income_shares(membership_id)`, and
`UNIQUE(income_occurrences.source_id, occurrence_date)`.

**Rationale**: additive DDL is safe on a populated database and replays cleanly in the test harness,
which executes every `.sql` file in filename order. No destructive change is needed because the
`expenses` table stays expense-only.

**Rollback plan**: restore the pre-migration database copy (`npm run db:backup`), then deploy the
previous image; the migration is forward-only by policy.

**Alternatives considered**: `drizzle-kit generate` output (equivalent SQL, but hand-written DDL
matches the existing `0001`/`0002` style and its CHECK constraints).

---

## R10. Testing strategy

**Decision**:

- Unit: income credit algebra (equal/custom/percent splits, remainder, receiver outside
  beneficiaries), remaining-principal/term derivation, due-date anchoring, guard predicates.
- Integration: edit expense replaces shares and keeps balances equal to a fresh equivalent entry;
  refusals are atomic (row and totals unchanged); mortgage edit leaves elapsed rows byte-equal and
  regenerates from the boundary; income create/edit/cancel with the `today` injection; ledger
  listing/filtering; export reconciliation; dashboard byKind signs; cross-family access returns 404.
- Gates: `npm run test`, `npm run typecheck`, `npm run lint`, `npm run check:i18n`.

**Rationale**: the constitution makes these areas mandatory-unit-test territory and requires
determinism; `createTestDatabase()` already replays migrations into `:memory:`, so the new tables are
exercised by the same harness.

**Alternatives considered**: snapshot tests of full schedules (brittle and unreadable); UI snapshot
tests (presentation-only code is exempt).

---

## Unresolved clarifications

None. Every `NEEDS CLARIFICATION` candidate was resolved in the spec's Clarifications section or by
the decisions above.
