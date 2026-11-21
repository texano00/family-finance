# UI Contracts

**Date**: 2026-11-21 | **Plan**: [plan.md](../plan.md) | **API**: [http-api.md](./http-api.md)

Every page is responsive down to 360 px width, keyboard operable, and uses semantic landmarks.
Financial figures are always rendered through `money.ts` (no ad-hoc formatting).

## Global shell

- Unauthenticated visitors see only login, signup, and invitation acceptance.
- Authenticated visitors always see the family name and their role; a member without a family is
  redirected to family onboarding.
- Errors are announced in a live region; destructive actions require an explicit confirmation.

## Pages

### `/signup`

Form: email, display name, password (minimum 10 characters). Submit creates the account and opens
family onboarding. States: idle, submitting, field errors, server error. Success is not silent: it
navigates to `/onboarding`.

### `/login`

Form: email, password. On success redirect to `/dashboard`. `401` shows one generic message
(no account enumeration).

### `/invite/[token]`

Shows the family name and the inviting admin, then a form with display name and password (or a
login prompt when the email already has an account). Invalid, used, revoked, or expired tokens show
a dedicated state with a "request a new invitation" instruction. No data is revealed for a token the
visitor cannot use.

### `/onboarding`

Form: family name and currency (default EUR; searchable list). Copy states that the creator becomes
admin. On success redirect to `/dashboard`.

### `/dashboard`

- **Primary chart**: grouped bars per member — paid vs owed.
- **Secondary chart**: net balance per member, positive and negative on opposite sides; zero line.
- **Summary cards**: family total, largest debtor, largest creditor.
- **Filters**: date range (current month, last 3 months, custom) and expense kinds. Filters
  re-fetch `/api/dashboard`; charts never aggregate client-side.
- **States**: empty (no expenses yet, with a call to add one), loading (skeleton), error (retry),
  single-member (neutral message).
- A member can identify who owes whom within 10 seconds (SC-009): the net chart labels include the
  amount and direction.
- Accessibility: charts have accessible tables or summarized text equivalents.

### `/expenses`

List with date, description, kind badge, amount, payer, participant count. Pagination. Filters by
kind and date. Actions: add, edit, delete (with confirmation). Empty state explains that expenses
are shared among selected members.

### `/expenses/new`

Form fields: description, amount (currency-aware, exponent-safe), date, payer (default: current
member), participants (default: all active members), split mode (equal | amounts | percentages).
Inline validation:
- Amount must be > 0 and have no more decimals than the currency allows.
- Shares must sum exactly to the amount; the remaining difference is shown live.
- Payer must be an active member; participants must be active members.
- The default equal split previews each member's computed share before saving (including the
  remainder allocation).

### `/expenses/[id]`

Read view plus edit and delete. Editing shows the same validation as the create form.

### `/recurring`

List of recurring groups with frequency, window, amount, next occurrence, and occurrence count.
Create/edit form adds frequency (weekly | monthly | yearly), start date, end date (required).
The form explains that changing a group regenerates future occurrences and leaves past ones
untouched, and shows how many occurrences will be replaced. Validation: end date ≥ start date;
warn when the window ends in the past.

### `/mortgage`

List of mortgages with principal, TAEG, plan, basis, remaining principal, and family-shared versus
payer-outlay totals.

### `/mortgage/new` (within `/mortgage`)

Form fields: description, principal, TAEG (percentage input, stored as basis points), term (months
or years), first due date, amortization plan (French | Italian), contribution basis
(principal only | total cost), payer, participants, split.
Live preview: computed total interest, installment count, first and last installment, and the
family-shared amount under the selected basis. A side panel explains the two bases with the
100,000 + 60,000 example from the spec.
Fallback link: "Record this commitment as a recurring expense instead", pre-filling the recurring
form. Validation: principal > 0, TAEG ≥ 0, term 1–600 months.

### `/mortgage/[id]`

Installment schedule table: index, due date, principal part, interest part, total, payer outlay, and
per-member shares. Toggle to show only future installments. Summary cards: remaining principal,
total interest, family-shared obligation, payer outlay, and the difference. Editing warns that only
future installments change.

### `/members`

Table: active members with role, joined date, and actions (promote, demote, remove — admins only).
Separate list: pending, expired, and revoked invitations with resend/revoke (admins only; resend
creates a new invitation). Non-admins see the same lists read-only and never see disabled admin
controls pretending to work: the controls are absent, and a short note explains the permission
(FR-007, FR-011).

### `/settings`

Read-only family name and currency; submission disabled with an explanation that changing them is
out of scope for v1. Export buttons: transactions CSV and database file.

## Cross-cutting invariants

- Every page that shows money uses the family currency and the same formatting helper.
- No page performs its own financial aggregation; totals come from the server responses.
- Empty, loading, and error states exist for every data page; no blank screens.
- All destructive actions (delete expense, remove member, cancel recurring group/mortgage) confirm
  and report the result.
