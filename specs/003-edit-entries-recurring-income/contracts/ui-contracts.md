# UI Contracts

**Date**: 2026-11-25 | **Plan**: [plan.md](../plan.md) | **Spec**: [spec.md](../spec.md) | **API**: [http-api.md](./http-api.md)

Server components render data; form submissions go through server actions in `src/app/actions.ts`;
JSON routes exist for API parity. No monetary arithmetic runs in the browser — every figure arrives
formatted or in minor units with an explicit formatter.

## Screens

### `/expenses` — ledger list (changed)

- Kind filter gains **Income** (`kind=income`); all four kinds selected by default.
- Row actions:
  - `one_time` → **Edit** link to `/expenses/[id]`.
  - `recurring` → **Edit series** link to `/recurring` (no inline edit).
  - `mortgage_installment` → no edit action; a muted note "Managed by the mortgage".
  - `income` → **Edit income** link to `/income/[sourceId]`.
- Income rows are visually distinguishable (badge with the income label) and show the credited
  amounts per beneficiary in the shares column.

### `/expenses/[id]` — edit one-time expense (new)

- Renders the same fields as the create form (description, amount with currency, date, payer,
  participants, split mode, per-member values), prefilled.
- **Save changes** → `PATCH /api/expenses/[id]` semantics through a server action; success redirects
  to `/expenses` with the list revalidated; **Cancel** returns to `/expenses`.
- On `409 KIND_NOT_EDITABLE` or when opened for a derived kind, render a notice instead of the form:
  recurring → link to the series page; mortgage installment → link to the mortgage; income → link to
  the income editor.
- Validation errors render in the existing `<ErrorBanner code>` mapped from `errors.<CODE>`; the
  first invalid field receives focus; entered values are preserved.
- Attribution line: "Last modified by {name} on {date}" (falls back to creator and creation time).
- Unknown or other-family id → `notFound()`.

### `/income` — definitions list and create (new)

- Header action **Add income**; nav item "Income" between Expenses and Recurring.
- Table columns: description, receiver, frequency, window, amount, occurrences, last occurrence,
  status (active / canceled), actions.
- Active rows → **Edit** and **Cancel**; canceled rows → muted "canceled" label and no actions.
- Create form fields: description, amount (currency hint), receiver (active members only),
  beneficiaries (checkbox group, all active members by default), split mode + per-member values,
  frequency, start date (defaults to today), end date (hint: inclusive).
- Empty state: "No income yet. Add the first recurring income to complete the household picture."
- Cancel without confirmation removes future occurrences only after the API returns
  `CONFIRMATION_REQUIRED`; the page then shows a confirm step with the occurrence count.

### `/income/[id]` — edit income and confirm impact (new)

- Prefilled form identical to create, plus a read-only line with the occurrence count and the next
  affected date.
- Save posts to the edit action. When the API answers `409 CONFIRMATION_REQUIRED`, the page renders
  the impact block (occurrences created / regenerated / removed, first affected date, new amount)
  and a **Confirm and save** button carrying `confirm=1`; **Back to editing** restores the form with
  the submitted values.
- Canceled source → read-only summary with the cancellation date.

### `/mortgage/[id]` — summary (changed)

- Adds **Edit mortgage** button (hidden when canceled) and the attribution line.
- Existing schedule table unchanged; the first row marked as elapsed/unavailable for individual
  edit if a note is shown at all (no row-level action is offered).

### `/mortgage/[id]/edit` — edit form (new)

- Prefilled with description, principal (currency hint), TAEG %, term months, first due date,
  amortization plan, contribution basis, payer, participants (equal split only, matching creation).
- Submits to `/mortgage/[id]/edit/preview` via POST so the preview reflects the edited values.

### `/mortgage/[id]/edit/preview` — impact confirmation (new)

- Recomputes the client-submitted values server-side (no writes) and renders the impact card:
  - elapsed installments kept (count, principal already repaid),
  - installments to regenerate, first new due date, resulting installment amount,
  - new remaining principal, new total interest, new total cost, family shared obligation, payer
    outlay.
- Hidden fields carry the edited values forward; **Confirm and save** posts to the save action with
  `confirm=1`; **Back** returns to the edit form with values intact.
- Refusals (`PRINCIPAL_BELOW_REPAID`, `TERM_BELOW_ELAPSED`, `NO_FUTURE_INSTALLMENTS`,
  `PARTICIPANT_NOT_ACTIVE`) render on the preview page with the explanation and no save button.

### `/dashboard` — changed

- Kind filter gains **Income**.
- "Family total" becomes net cash flow (income negative) and its label reflects that.
- Balances table keeps Paid / Share / Net; a hint under the table explains that Paid includes income
  received (negative when the member only receives income).

## Behaviour rules

| Rule | Rationale |
|---|---|
| Every edit screen keeps the submitted values on validation failure | Prevents re-typing (spec SC-009) |
| Confirmation steps are only reachable when the server computed an impact | Single source of truth (research R5) |
| No edit action is offered for derived rows; the note names the correct place | FR-026, FR-030 |
| Cancel/back never writes | Predictable recovery |
| Amount inputs accept `.` or `,` and are parsed with the family currency precision | Existing `parseMoney` contract |
| Dates are calendar dates, never timestamps | Spec boundary rule |
| The save control is disabled after first submit to prevent double writes | Idempotent-feeling UX |

## Accessibility and responsiveness

- Every field keeps a `<label>` association; beneficiary and participant lists use `fieldset` +
  `legend`.
- Error banners are rendered at the top of the form and also referenced from the summary text in
  `aria-live="polite"` so screen readers announce refusals.
- Focus moves to the first invalid control after a failed save.
- Forms stack to one column below the `sm` breakpoint; tables scroll horizontally with a labelled
  caption.
- All controls are reachable by keyboard; the confirm step is reachable without a pointer.

## Localization

- All new text goes through `next-intl`; the key inventory is in
  [i18n-catalog.md](./i18n-catalog.md).
- Money and dates are formatted with the active locale and the family currency via
  `formatMoney` / date helpers; no symbol or separator lives in a message.
- Every new screen has an Italian and an English variant committed in the same change; `npm run
  check:i18n` must pass.
