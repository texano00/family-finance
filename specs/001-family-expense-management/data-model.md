# Data Model: Family Expense Management

**Date**: 2026-11-21 | **Plan**: [plan.md](./plan.md) | **Spec**: [spec.md](./spec.md)

All monetary columns are integer **minor units** (`INTEGER`) in the family's currency. Calendar
dates are ISO `YYYY-MM-DD` text; timestamps are UTC ISO-8601 text. Identifiers are UUIDv7 text.

## Entity Relationship Overview

```mermaid
erDiagram
    users ||--o{ memberships : "has"
    families ||--o{ memberships : "contains"
    families ||--o{ invitations : "issues"
    families ||--o{ expenses : "owns"
    families ||--o{ recurring_groups : "defines"
    families ||--o{ mortgages : "defines"
    users ||--o{ sessions : "opens"
    memberships ||--o{ expenses : "pays"
    memberships ||--o{ expense_shares : "owes"
    expenses ||--o{ expense_shares : "split into"
    recurring_groups ||--o{ expenses : "materializes"
    mortgages ||--o{ expenses : "materializes"
```

## Tables

### users

| Column | Type | Constraints |
|---|---|---|
| id | TEXT PK | UUIDv7 |
| email | TEXT | NOT NULL, UNIQUE, stored lowercase |
| display_name | TEXT | NOT NULL, 1–80 chars |
| password_hash | TEXT | NOT NULL, Argon2id |
| created_at | TEXT | NOT NULL |
| updated_at | TEXT | NOT NULL |

### sessions

| Column | Type | Constraints |
|---|---|---|
| id | TEXT PK | 32-byte random, stored as hex |
| user_id | TEXT FK → users.id | NOT NULL, ON DELETE CASCADE |
| expires_at | TEXT | NOT NULL |
| last_used_at | TEXT | NOT NULL |
| created_at | TEXT | NOT NULL |

Index: `sessions(user_id)`, `sessions(expires_at)`.

### families

| Column | Type | Constraints |
|---|---|---|
| id | TEXT PK | UUIDv7 |
| name | TEXT | NOT NULL, 1–80 chars |
| currency | TEXT | NOT NULL, ISO 4217 code; minor-unit exponent from the currency table |
| created_by_user_id | TEXT FK → users.id | NOT NULL |
| created_at | TEXT | NOT NULL |

### memberships

| Column | Type | Constraints |
|---|---|---|
| id | TEXT PK | UUIDv7 |
| family_id | TEXT FK → families.id | NOT NULL, ON DELETE CASCADE |
| user_id | TEXT FK → users.id | NOT NULL |
| role | TEXT | NOT NULL, CHECK IN ('admin','member') |
| status | TEXT | NOT NULL, CHECK IN ('active','removed') |
| joined_at | TEXT | NOT NULL |
| removed_at | TEXT | NULL; required when status = 'removed' |

Constraints: `UNIQUE(family_id, user_id)`. Index: `memberships(family_id, status)`.

### invitations

| Column | Type | Constraints |
|---|---|---|
| id | TEXT PK | UUIDv7 |
| family_id | TEXT FK → families.id | NOT NULL, ON DELETE CASCADE |
| email | TEXT | NOT NULL, lowercase |
| token_hash | TEXT | NOT NULL, UNIQUE (SHA-256 of the link token) |
| invited_by_membership_id | TEXT FK → memberships.id | NOT NULL |
| expires_at | TEXT | NOT NULL |
| accepted_at | TEXT | NULL |
| revoked_at | TEXT | NULL |
| created_at | TEXT | NOT NULL |

Partial unique index: one **pending** invitation per `(family_id, email)`
`WHERE accepted_at IS NULL AND revoked_at IS NULL`.
Status is derived: `accepted` if `accepted_at` set; `revoked` if `revoked_at` set; `expired` if
`expires_at < now`; otherwise `pending`.

### recurring_groups

| Column | Type | Constraints |
|---|---|---|
| id | TEXT PK | UUIDv7 |
| family_id | TEXT FK → families.id | NOT NULL, ON DELETE CASCADE |
| description | TEXT | NOT NULL, 1–200 chars |
| amount_minor | INTEGER | NOT NULL, > 0 |
| currency | TEXT | NOT NULL, must equal `families.currency` |
| payer_membership_id | TEXT FK → memberships.id | NOT NULL |
| frequency | TEXT | NOT NULL, CHECK IN ('weekly','monthly','yearly') |
| start_date | TEXT | NOT NULL |
| end_date | TEXT | NOT NULL, CHECK (end_date >= start_date) |
| created_by_membership_id | TEXT FK → memberships.id | NOT NULL |
| created_at / updated_at | TEXT | NOT NULL |
| canceled_at | TEXT | NULL |

### mortgages

| Column | Type | Constraints |
|---|---|---|
| id | TEXT PK | UUIDv7 |
| family_id | TEXT FK → families.id | NOT NULL, ON DELETE CASCADE |
| description | TEXT | NOT NULL, default "Mortgage" |
| principal_minor | INTEGER | NOT NULL, > 0 |
| taeg_bp | INTEGER | NOT NULL, >= 0 (basis points, 345 = 3.45%) |
| term_months | INTEGER | NOT NULL, 1–600 |
| first_due_date | TEXT | NOT NULL |
| amortization_plan | TEXT | NOT NULL, CHECK IN ('french','italian') |
| contribution_basis | TEXT | NOT NULL, CHECK IN ('principal_only','total_cost') |
| payer_membership_id | TEXT FK → memberships.id | NOT NULL |
| computed_interest_minor | INTEGER | NOT NULL, snapshot for display |
| computed_total_minor | INTEGER | NOT NULL, snapshot for display |
| created_at / updated_at | TEXT | NOT NULL |
| canceled_at | TEXT | NULL |

### expenses

A single ledger for every family cost, including materialized recurring occurrences and mortgage
installments. `amount_minor` is always the **family-shared** obligation.

| Column | Type | Constraints |
|---|---|---|
| id | TEXT PK | UUIDv7 |
| family_id | TEXT FK → families.id | NOT NULL, ON DELETE CASCADE |
| kind | TEXT | NOT NULL, CHECK IN ('one_time','recurring','mortgage_installment') |
| description | TEXT | NOT NULL, 1–200 chars |
| amount_minor | INTEGER | NOT NULL, > 0 |
| currency | TEXT | NOT NULL, must equal `families.currency` |
| expense_date | TEXT | NOT NULL, ISO date |
| payer_membership_id | TEXT FK → memberships.id | NOT NULL |
| recurring_group_id | TEXT FK → recurring_groups.id | NULL; required when kind = 'recurring' |
| mortgage_id | TEXT FK → mortgages.id | NULL; required when kind = 'mortgage_installment' |
| installment_index | INTEGER | NULL; required when kind = 'mortgage_installment' |
| principal_part_minor | INTEGER | NULL; set for installments |
| interest_part_minor | INTEGER | NULL; set for installments, >= 0 |
| payer_outlay_minor | INTEGER | NULL; defaults to `amount_minor`; for installments holds principal + interest |
| created_by_membership_id | TEXT FK → memberships.id | NULL (NULL for generated rows) |
| created_at / updated_at | TEXT | NOT NULL |

Constraints:
- `CHECK (kind <> 'recurring' OR recurring_group_id IS NOT NULL)`
- `CHECK (kind <> 'mortgage_installment' OR (mortgage_id IS NOT NULL AND installment_index IS NOT NULL))`
- `UNIQUE(recurring_group_id, expense_date)`
- `UNIQUE(mortgage_id, installment_index)`

Indexes: `expenses(family_id, expense_date)`, `expenses(family_id, kind, expense_date)`,
`expenses(payer_membership_id)`.

### expense_shares

| Column | Type | Constraints |
|---|---|---|
| id | TEXT PK | UUIDv7 |
| expense_id | TEXT FK → expenses.id | NOT NULL, ON DELETE CASCADE |
| membership_id | TEXT FK → memberships.id | NOT NULL |
| share_minor | INTEGER | NOT NULL, >= 0 |

Constraints: `UNIQUE(expense_id, membership_id)`. Index: `expense_shares(membership_id)`.

## Derived Values (not stored)

- **Paid per member** = `SUM(expenses.amount_minor)` where the member is the payer.
- **Owed per member** = `SUM(expense_shares.share_minor)` for the member.
- **Net balance** = paid − owed.
- **Payer outlay** = `SUM(expenses.payer_outlay_minor)` where the member is the payer; used only in
  mortgage summaries, never in balances.
- **Remaining principal** at a date = principal − sum of `principal_part_minor` for installments
  with `due_date <= date`.

## Invariants

- **INV-1 (share completeness)**: for every expense, `SUM(share_minor) = amount_minor`.
- **INV-2 (zero-sum balances)**: for every family, `SUM(paid − owed) = 0` over all members.
- **INV-3 (admin presence)**: every family has at least one active membership with role `admin`;
  checked inside the transaction that demotes or removes an admin.
- **INV-4 (historical shares)**: removing a member never deletes shares; only access is revoked.
- **INV-5 (household isolation)**: every query is keyed by `family_id`, and every joined row must
  belong to the same family; enforced by the repository layer and asserted in tests.
- **INV-6 (principal reconciliation)**: for every mortgage, `SUM(principal_part_minor) =
  principal_minor`.
- **INV-7 (occurrence window)**: every recurring expense has `start_date <= expense_date <=
  end_date` of its group.
- **INV-8 (single currency)**: every `currency` equals the owning family's currency.

## State Transitions

| Entity | From | Trigger | To |
|---|---|---|---|
| Invitation | pending | invitee accepts | accepted (creates user if needed, membership active) |
| Invitation | pending | admin revokes | revoked |
| Invitation | pending | `expires_at` passes | expired (derived) |
| Membership | active | admin removes | removed (sessions deleted) |
| Membership | active | admin promotes/demotes | active, role changed (last-admin guard) |
| Recurring group | active | edit | active (future occurrences regenerated) |
| Recurring group | active | cancel | canceled (future occurrences deleted) |
| Mortgage | active | edit | active (future installments regenerated) |
| Mortgage | active | cancel | canceled (future installments deleted) |

## Validation Rules

| Rule | Enforcement | Requirement |
|---|---|---|
| Amount precision ≤ currency exponent | Zod + `money.ts` | FR-032 |
| Shares sum to expense amount | service transaction | FR-014, FR-034 |
| Participants must be active members of the family | service | FR-013, FR-005 |
| End date ≥ start date | DB CHECK + Zod | FR-015 |
| Last admin cannot be demoted/removed | service transaction | FR-009 |
| Invitation single-use, unexpired, pending | service | FR-004, FR-005 |
| Cross-family access | repository scoping | FR-006, Principle II |
| Mortgage term, rate, and basis required | Zod + DB CHECK | FR-020, FR-022 |
