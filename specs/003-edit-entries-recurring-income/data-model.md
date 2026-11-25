# Data Model: Editing Recorded Entries and Recurring Income

**Date**: 2026-11-25 | **Plan**: [plan.md](./plan.md) | **Spec**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

Monetary columns are integer **minor units** in the family's currency. Calendar dates are ISO
`YYYY-MM-DD` text; timestamps are UTC ISO-8601 text; identifiers are UUIDv7 text. All new tables
carry `family_id` and are reached only through services that take the family from the session
context (Principle II).

## Entity Relationship Overview

```mermaid
erDiagram
    families ||--o{ income_sources : "defines"
    memberships ||--o{ income_sources : "receives"
    income_sources ||--o{ income_occurrences : "materializes"
    income_occurrences ||--o{ income_shares : "credits"
    memberships ||--o{ income_shares : "is credited"
    memberships ||--o{ expenses : "updated by"
    memberships ||--o{ mortgages : "updated by"
    families ||--o{ expenses : "owns"
    families ||--o{ expense_shares : "scopes"
```

`expenses` stays expense-only (`one_time`, `recurring`, `mortgage_installment`). `income` is a new
ledger kind produced by `income_occurrences`, never by `expenses` rows (see research R1).

## New tables

### income_sources

The editable definition of a recurring income.

| Column | Type | Constraints |
|---|---|---|
| id | TEXT PK | UUIDv7 |
| family_id | TEXT FK → families.id | NOT NULL, ON DELETE CASCADE |
| description | TEXT | NOT NULL, 1–200 chars after trim |
| amount_minor | INTEGER | NOT NULL, CHECK > 0 |
| currency | TEXT | NOT NULL; must equal `families.currency` |
| receiver_membership_id | TEXT FK → memberships.id | NOT NULL; must be an active member of the family at write time |
| split_mode | TEXT | NOT NULL, CHECK IN ('equal','amounts','percentages'), default 'equal' |
| split_values_json | TEXT | NULL; JSON object `{ "<membershipId>": number }` when mode ≠ 'equal'; must parse and match `splitSchema` |
| frequency | TEXT | NOT NULL, CHECK IN ('weekly','monthly','yearly') |
| start_date | TEXT | NOT NULL, ISO date |
| end_date | TEXT | NOT NULL, ISO date, CHECK (end_date >= start_date) |
| created_by_membership_id | TEXT FK → memberships.id | NOT NULL |
| updated_by_membership_id | TEXT FK → memberships.id | NULL (set on every edit) |
| created_at / updated_at | TEXT | NOT NULL |
| canceled_at | TEXT | NULL |

Index: `income_sources(family_id)`.

Storing the split configuration (unlike `recurring_groups`) is required because FR-012 allows editing
the beneficiaries and split, and FR-031/FR-032 require a server-computed impact before saving.

### income_occurrences

One materialized period of an income source.

| Column | Type | Constraints |
|---|---|---|
| id | TEXT PK | UUIDv7 |
| family_id | TEXT FK → families.id | NOT NULL, ON DELETE CASCADE |
| source_id | TEXT FK → income_sources.id | NOT NULL, ON DELETE CASCADE |
| occurrence_date | TEXT | NOT NULL, ISO date |
| amount_minor | INTEGER | NOT NULL, CHECK > 0 (snapshot at generation time) |
| currency | TEXT | NOT NULL |
| receiver_membership_id | TEXT FK → memberships.id | NOT NULL (snapshot) |
| created_at / updated_at | TEXT | NOT NULL |

`UNIQUE(source_id, occurrence_date)`; index `income_occurrences(family_id, occurrence_date)`.

### income_shares

The credited portion of one occurrence per beneficiary.

| Column | Type | Constraints |
|---|---|---|
| id | TEXT PK | UUIDv7 |
| occurrence_id | TEXT FK → income_occurrences.id | NOT NULL, ON DELETE CASCADE |
| membership_id | TEXT FK → memberships.id | NOT NULL |
| share_minor | INTEGER | NOT NULL, CHECK >= 0 |

`UNIQUE(occurrence_id, membership_id)`; index `income_shares(membership_id)`.
Invariant: `SUM(share_minor) = income_occurrences.amount_minor` for every occurrence, enforced by
`computeShares` + `allocateEqual`/`allocatePercentages` before insert.

## Changed tables (additive)

| Table | Column | Type | Notes |
|---|---|---|---|
| expenses | updated_by_membership_id | TEXT FK → memberships.id NULL | last editor; legacy rows NULL → display creator + `created_at` |
| mortgages | updated_by_membership_id | TEXT FK → memberships.id NULL | last editor; same fallback |

No column is removed, renamed, or retyped. `expenses.kind` values are unchanged.

## Balance algebra (derived, never stored)

For each member $m$ in the family:

$$\text{paid}(m) = \sum_{\text{expenses, payer}=m} amount - \sum_{\text{income, receiver}=m} amount$$

$$\text{owed}(m) = \sum_{\text{expense\_shares of } m} share - \sum_{\text{income\_shares of } m} share$$

$$\text{net}(m) = \text{paid}(m) - \text{owed}(m), \qquad \sum_m \text{net}(m) = 0$$

`getBalances` keeps throwing `BALANCE_INVARIANT_VIOLATED` if the sum is not exactly zero.

**Worked example**: income 300.00 received by A, split equally among A, B, C →
`paid(A) = -300`, `owed(A) = -100`, `owed(B) = -100`, `owed(C) = -100`;
`net(A) = -200`, `net(B) = +100`, `net(C) = +100`; sum `0`.

## Validation rules

| Rule | Source requirement | Enforcement |
|---|---|---|
| Amount is a positive integer in the family currency's precision | FR-008, FR-014, SC-011 | `parseMoney` in the action layer, Zod `.int().positive()` in the service schema |
| Beneficiary list is non-empty and every member is active | FR-014 | `assertActiveMembership` per member before insert/update |
| Split sums exactly to the amount | FR-011, SC-011 | `computeShares` (throws `SHARE_SUM_MISMATCH`, `NEGATIVE_SHARE`) |
| End date is not before start date | FR-014 | `generateOccurrences` (throws `END_BEFORE_START`) |
| One occurrence per period, inclusive, none outside the window | FR-009 | `occurrenceDates` + `UNIQUE(source_id, occurrence_date)` |
| Occurrences dated before the save date are never rewritten | FR-012, FR-019 | every edit deletes/regenerates only rows with `date >= today` |
| Edits name the last editor | FR-005, FR-025 | `updated_by_membership_id` from the session membership |
| Expense edit applies only to one-time rows | FR-030 | `kind !== 'one_time'` → `409 KIND_NOT_EDITABLE` |
| Mortgage principal cannot fall below repaid principal | FR-021 | guard before the transaction → `422 PRINCIPAL_BELOW_REPAID` |
| Term cannot fall below the elapsed installment count | FR-021 | guard → `422 TERM_BELOW_ELAPSED` |
| Regenerated numbering has no gaps or duplicates | FR-020 | numbering continues from `n_elapsed + 1`; `UNIQUE(mortgage_id, installment_index)` |
| Remaining principal equals the sum of regenerated principal parts | FR-020, SC-005 | `buildSchedule` remainder absorbed by the last installment; asserted in tests |

## State transitions

**Income source**: `active → canceled`. Cancelling deletes occurrences dated on or after the save
date and sets `canceled_at`; elapsed occurrences and their shares remain. A canceled source is
read-only (`409 CANCELED`).

**Income occurrence**: `generated → elapsed`. Transition happens implicitly when the save date
passes `occurrence_date`; no write occurs. Elapsed occurrences are immutable for every future edit
and for cancellation.

**Mortgage**: `active → canceled` (unchanged) and `active → edited`. An edit regenerates future
installments and updates `computed_interest_minor` / `computed_total_minor`; elapsed installments
keep their stored principal/interest/shares/attribution forever.

**Expense**: `recorded → edited*`. Each edit replaces descriptive fields, payer, participants, and
shares in one transaction; `payer_outlay_minor` follows the edited amount (mortgage installments are
excluded from this path).

## Derived versus stored

- Stored: source definitions, occurrences, shares, mortgage `computed_*` snapshots, attribution.
- Derived on every read: member paid/owed/net, dashboard breakdown, remaining principal, remaining
  term, family shared obligation, payer outlay, ledger listing, CSV export.
- No balance, chart, or dashboard figure is cached in a table.
