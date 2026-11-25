# Quickstart: Validating Editing and Recurring Income

**Date**: 2026-11-25 | **Plan**: [plan.md](./plan.md) | **Spec**: [spec.md](./spec.md) | **Data model**: [data-model.md](./data-model.md) | **API**: [contracts/http-api.md](./contracts/http-api.md)

A run-and-check guide, not an implementation script. Each scenario states the expected observable
outcome; exact field names live in the contracts.

## Prerequisites

- Node.js 22+, npm
- A scratch database (never the real one): `export DATABASE_PATH=./data/quickstart.sqlite`

## Setup

```bash
npm install
npm run db:migrate          # applies 0003 alongside the existing migrations
npm run typecheck
npm run lint
npm run check:i18n
npm test
```

Expected: all gates exit 0; `0003_income_and_edit_attribution.sql` is applied once and creates
`income_sources`, `income_occurrences`, `income_shares` plus the two attribution columns.

Optionally seed demo data with `npm run seed:demo`, then start the app with `npm run dev` and sign
in as the seeded admin.

## Scenario 1 — Correct a one-time expense

1. Open **Expenses → Add expense**: 90.00, paid by Ada, shared equally by Ada, Bob, Cara.
2. Open the row's **Edit**, change the amount to 120.00 and the payer to Bob, save.
3. Check the ledger: each share is 40.00, the payer is Bob, Ada no longer appears as payer.
4. Open **Dashboard**: each member's paid/owed/net matches a freshly created 120.00 expense.
5. Open **Expenses** and try **Edit** on a recurring occurrence and on a mortgage installment.

Expected: step 3–4 consistent, net balances still sum to 0.00; step 5 shows a notice pointing to the
series or the mortgage and offers no form.

## Scenario 2 — Record a recurring income

1. Open **Income → Add income**: 300.00, receiver Ada, beneficiaries Ada/Bob/Cara equal, monthly,
   2026-01-01 → 2026-12-31.
2. Check the ledger with the **Income** filter.

Expected: 12 occurrences, one per month, identifiable as income; on the dashboard the members'
figures move by +100.00 each and Ada by −200.00 (income credited to beneficiaries, held by the
receiver), with the net sum still 0.00.

## Scenario 3 — Edit an income

1. Open **Income**, choose Ada's definition, change the amount to 360.00, save.
2. The page asks for confirmation and states how many occurrences are created, regenerated, or
   removed; confirm.

Expected: occurrences dated before the save date keep 300.00; occurrences dated on or after it use
360.00; no occurrence is duplicated; ending the definition earlier shows how many future
occurrences will be removed before anything changes.

## Scenario 4 — Edit a mortgage

1. Create a mortgage of 120,000.00, TAEG 3.45, 120 months, first due date 6 months in the past,
   plan French, basis principal only.
2. Open **Mortgage → detail → Edit mortgage**, change the TAEG to 4.10, continue.
3. Review the impact preview: elapsed installments kept, installments to regenerate, first new due
   date, new installment amount, new remaining principal, new interest totals.
4. Confirm.

Expected: the 6 elapsed installments keep identical principal, interest, and shares; regenerated
installments start at the edited first due date advanced by 6 months, are numbered 7…120 without
gaps, and their principal parts sum exactly to the remaining principal. The detail page totals match
the schedule and the dashboard matches the ledger.

## Scenario 5 — Refusals leave data untouched

1. In the mortgage edit preview, set the principal below the amount already repaid → expect
   `PRINCIPAL_BELOW_REPAID` and no save button.
2. Set the term below the elapsed count → expect `TERM_BELOW_ELAPSED`.
3. Edit an income so its custom split does not sum to the amount → expect `SHARE_SUM_MISMATCH`.
4. Edit an expense removing all participants → expect `NO_PARTICIPANTS`.

Expected: after every refusal the detail pages, the schedule, and the balances are unchanged.

## Scenario 6 — Export and reconciliation

1. **Settings → Download transactions CSV**.
2. Open the file: income rows carry `kind=income`, positive amounts, receiver as payer, and the
   credited amount as share.
3. Recompute each member's net from the CSV (expense amounts/shares minus income amounts/shares) and
   compare with the dashboard.

Expected: identical figures to the minor unit, and the net column sums to zero.

## Scenario 7 — Both languages

Switch the interface language to Italian and walk Scenarios 1–4 again.

Expected: every new label, notice, confirmation sentence, and validation message appears in Italian;
no raw keys; amounts and dates follow Italian formatting while keeping the family currency.

## Automated coverage

| Area | Test |
|---|---|
| Income credit algebra, remainder, receiver outside beneficiaries | `tests/unit/income.test.ts` |
| Remaining principal/term, due-date anchoring, guards | `tests/unit/mortgage-recalculation.test.ts` |
| Expense edit replaces shares; refusals atomic | `tests/integration/expense-edit.test.ts` |
| Income create/edit/cancel with injected save date | `tests/integration/income.test.ts` |
| Mortgage edit freezes elapsed rows and regenerates the rest | `tests/integration/mortgage-edit.test.ts` |
| Ledger listing, filters, export reconciliation | `tests/integration/ledger.test.ts` |
| Zero-sum with income, removed members, filters | `tests/integration/balances.test.ts` |

Run a single file with `npx vitest run tests/integration/mortgage-edit.test.ts`.

## Done criteria

- `npm run typecheck`, `npm run lint`, `npm run check:i18n`, `npm test` pass.
- Scenarios 1–7 produce the stated outcomes.
- The migration applies cleanly to a copy of an existing database and the restore-from-backup plan
  (documented in `research.md`, R9) is unchanged.
