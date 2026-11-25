# i18n Catalog Contract

**Date**: 2026-11-25 | **Plan**: [plan.md](../plan.md) | **Spec**: [spec.md](../spec.md) | **Base contract**: [002 i18n catalog](../../002-container-release-i18n/contracts/i18n-catalog.md)

Rules inherited from feature 002: `messages/en.json` is the source of truth, `it.json` must mirror
the key set exactly, ICU syntax only, lower-camel keys, no currency symbols inside messages, and
`npm run check:i18n` fails on missing, extra, empty, argument-mismatched, or unreferenced keys
(`errors.*` are exempt from the dead-key check because they are resolved dynamically).

## New and changed keys

| Key | en | it | ICU args |
|---|---|---|---|
| `nav.income` | Income | Entrate | — |
| `common.save` | Save | Salva | — |
| `common.cancel` | Cancel | Annulla | — |
| `common.back` | Back | Indietro | — |
| `common.confirm` | Confirm | Conferma | — |
| `expenses.income` | Income | Entrate | — |
| `expenses.edit` | Edit | Modifica | — |
| `expenses.editSeries` | Edit series | Modifica serie | — |
| `expenses.managedByMortgage` | Managed by the mortgage | Gestito dal mutuo | — |
| `expenses.editIncome` | Edit income | Modifica entrata | — |
| `expenses.lastModified` | Last modified by {name} on {date} | Ultima modifica di {name} il {date} | name, date |
| `expenseEdit.title` | Edit expense | Modifica spesa | — |
| `expenseEdit.save` | Save changes | Salva modifiche | — |
| `expenseEdit.recurringNotice` | This entry belongs to a recurring series. Change the series instead. | Questa voce appartiene a una serie ricorrente. Modifica la serie. | — |
| `expenseEdit.mortgageNotice` | This installment belongs to a mortgage. Change the mortgage instead. | Questa rata appartiene a un mutuo. Modifica il mutuo. | — |
| `income.title` | Income | Entrate | — |
| `income.add` | Add income | Aggiungi entrata | — |
| `income.definitions` | Income definitions | Definizioni entrate | — |
| `income.empty` | No income yet. Add the first recurring income to complete the household picture. | Nessuna entrata. Aggiungi la prima entrata ricorrente per completare il quadro familiare. | — |
| `income.addTitle` | Add recurring income | Aggiungi entrata ricorrente | — |
| `income.editTitle` | Edit recurring income | Modifica entrata ricorrente | — |
| `income.description` | Description | Descrizione | — |
| `income.amount` | Amount ({currency}) | Importo ({currency}) | currency |
| `income.receiver` | Receiver | Percettore | — |
| `income.beneficiaries` | Beneficiaries | Beneficiari | — |
| `income.split` | Split | Ripartizione | — |
| `income.frequency` | Frequency | Frequenza | — |
| `income.window` | Window | Periodo | — |
| `income.occurrences` | Occurrences | Occorrenze | — |
| `income.lastOccurrence` | Last occurrence | Ultima occorrenza | — |
| `income.status` | Status | Stato | — |
| `income.active` | active | attiva | — |
| `income.cancel` | Cancel income | Dismetti entrata | — |
| `income.canceled` | canceled | dismessa | — |
| `income.start` | Start | Inizio | — |
| `income.end` | End | Fine | — |
| `income.endHint` | Inclusive. Future occurrences are generated on save. | Inclusa. Le occorrenze future vengono generate al salvataggio. | — |
| `income.create` | Create income | Crea entrata | — |
| `income.save` | Save income | Salva entrata | — |
| `income.confirmTitle` | Review the impact | Verifica l'impatto | — |
| `income.confirmIntro` | This change affects {count} occurrences. | Questa modifica riguarda {count} occorrenze. | count |
| `income.confirmSave` | Confirm and save | Conferma e salva | — |
| `income.impactCreated` | {count, plural, one {# occurrence will be created} other {# occurrences will be created}} | {count, plural, one {# occorrenza verrà creata} other {# occorrenze verranno create}} | count |
| `income.impactRegenerated` | {count, plural, one {# occurrence will be regenerated} other {# occurrences will be regenerated}} | {count, plural, one {# occorrenza verrà rigenerata} other {# occorrenze verranno rigenerate}} | count |
| `income.impactRemoved` | {count, plural, one {# occurrence will be removed} other {# occurrences will be removed}} | {count, plural, one {# occorrenza verrà rimossa} other {# occorrenze verranno rimosse}} | count |
| `income.cancelConfirm` | This removes {count} future occurrences. | Rimuove {count} occorrenze future. | count |
| `mortgage.edit` | Edit mortgage | Modifica mutuo | — |
| `mortgage.lastModified` | Last modified by {name} on {date} | Ultima modifica di {name} il {date} | name, date |
| `mortgageEdit.title` | Edit mortgage | Modifica mutuo | — |
| `mortgageEdit.previewTitle` | Review the recalculated plan | Verifica il piano ricalcolato | — |
| `mortgageEdit.previewIntro` | Installments dated before the save date stay unchanged; the rest is recalculated. | Le rate precedenti al salvataggio restano invariate; le altre vengono ricalcolate. | — |
| `mortgageEdit.elapsedKept` | {count, plural, one {# installment kept} other {# installments kept}} | {count, plural, one {# rata mantenuta} other {# rate mantenute}} | count |
| `mortgageEdit.regenerated` | {count, plural, one {# installment regenerated} other {# installments regenerated}} | {count, plural, one {# rata rigenerata} other {# rate rigenerate}} | count |
| `mortgageEdit.firstNewDue` | First recalculated installment | Prima rata ricalcolata | — |
| `mortgageEdit.newInstallment` | New installment | Nuova rata | — |
| `mortgageEdit.remainingPrincipal` | New remaining principal | Nuovo capitale residuo | — |
| `mortgageEdit.futureInterest` | Interest from the save date | Interessi dal salvataggio | — |
| `mortgageEdit.totalInterest` | Total interest | Interessi totali | — |
| `mortgageEdit.totalCost` | Total cost | Costo totale | — |
| `mortgageEdit.familyShared` | Family shared | Quota familiare | — |
| `mortgageEdit.payerOutlay` | Payer outlay | Esborso pagatore | — |
| `mortgageEdit.save` | Save changes | Salva modifiche | — |
| `dashboard.income` | Income | Entrate | — |
| `dashboard.familyNet` | Net cash flow | Saldo di cassa | — |
| `dashboard.paidHint` | Paid includes income received, so it can be negative for a member who only receives income. | Il pagato include le entrate ricevute e può essere negativo per chi riceve solo entrate. | — |
| `errors.KIND_NOT_EDITABLE` | This entry cannot be edited on its own. | Questa voce non è modificabile singolarmente. | — |
| `errors.CONFIRMATION_REQUIRED` | Review the impact and confirm. | Verifica l'impatto e conferma. | — |
| `errors.PRINCIPAL_BELOW_REPAID` | The principal must stay above the amount already repaid. | Il capitale deve restare sopra quanto già rimborsato. | — |
| `errors.TERM_BELOW_ELAPSED` | The term cannot be shorter than the installments already elapsed. | La durata non può essere inferiore alle rate già maturate. | — |
| `errors.NO_FUTURE_INSTALLMENTS` | No future installment is left to recalculate. | Non restano rate future da ricalcolare. | — |
| `errors.NO_BENEFICIARIES` | Select at least one beneficiary. | Seleziona almeno un beneficiario. | — |
| `errors.INVALID_SPLIT_VALUES` | The saved split values are invalid. | I valori di ripartizione salvati non sono validi. | — |

## Removals and renames

- `dashboard.familyTotal` is replaced by `dashboard.familyNet` (same position, new meaning: signed
  cash flow). Removing the old key keeps `check:i18n` free of dead keys.

## Reused keys

Edit screens reuse `expenseForm.*` (description, amount, date, payer, participants, split, values) and
`mortgage.*` (taeg, term, firstInstallment, amortizationPlan, contributionBasis, principalOnly,
totalCost, payer, participants) rather than duplicating labels.

## Contract checks

| Check | Failure mode |
|---|---|
| Key sets identical across catalogs | CI fails listing missing/extra keys |
| ICU parse and argument parity per key | CI fails with key and difference |
| Every non-`errors.*` key referenced from `src/**` | CI fails on dead keys |
| No currency symbol or separator inside a message | Review rule; amounts formatted by `formatMoney` |
| Both languages ship in the same change | Review rule (SC-010) |
