# Feature Specification: Editing Recorded Entries and Recurring Income

**Feature Branch**: `003-edit-entries-recurring-income`

**Created**: 2026-11-25

**Status**: Draft

**Input**: User description: "(feat) allow editing an already recorded mortgage and therefore the
automatic recalculation of the payments made; (feat) add the possibility of a recurring income
(e.g. universal child allowance) and its modification; (feat) allow editing an already recorded
single expense."

## Clarifications

### Session 2026-11-25

Decisions taken autonomously (no reviewer was available during specification or during the
clarification pass); each one takes the most conservative option that keeps the existing ledger
invariants intact.

- Q: When a mortgage with already-elapsed installments is edited, what happens to those
  installments? → A: They are frozen as historical facts; only the remaining principal, remaining
  term, and future installments are recalculated. A full restatement of past installments is out of
  scope.
- Q: How does a recurring income interact with the family balances? → A: It credits the
  beneficiaries (reducing what they owe toward shared costs) and places the whole amount on the
  receiving member, so the sum of net balances stays zero. Income is not a separate, disconnected
  informational total.
- Q: Are one-off incomes in scope? → A: No. Income is recorded only as a recurring definition; a
  single-period income is expressed as a recurring income whose start and end fall in the same
  period.
- Q: Should a single occurrence of a recurring series (expense or income) be editable on its own? →
  A: No. Only the series definition is editable; an occurrence always reflects its definition, and a
  deviation is recorded as a separate entry.
- Q: What separates an elapsed entry from one that an edit may still recalculate? → A: The save
  date. Entries dated before the save date are elapsed and frozen; entries dated on or after it are
  recalculated. No user-chosen effective date is offered.
- Q: Should a mortgage edit show its impact before it is stored? → A: Yes. The member sees how many
  installments will be regenerated, the resulting installment amount, the new remaining principal,
  and the new total interest, and must confirm.
- Q: What happens when the first due date changes after some installments have elapsed? → A:
  Elapsed installments keep their recorded dates; regenerated installments follow the edited first
  due date advanced by the number of elapsed installments.
- Q: Must income occurrences appear in the exported data and in the breakdown by kind? → A: Yes.
  Income carries its own kind in exports and in the dashboard breakdown, and reconciles with
  balances.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Correct a one-time expense already recorded (Priority: P1)

A family member notices that an expense they entered earlier has a wrong amount, date, payer,
description, participant list, or split. They open the expense, change the fields that are wrong,
and save. Every member immediately sees the corrected figures in the ledger, the balances, and the
dashboard, with no leftover share from the old version and no need to delete and re-enter the
expense.

**Why this priority**: Entry mistakes are the most frequent financial operation in daily use. Today
the only recovery is delete-and-recreate, which loses the original record and briefly shows wrong
balances. Correcting in place is the smallest, highest-frequency slice of value and is independent
of the other two stories.

**Independent Test**: Record a 90.00 expense paid by A and shared by A, B, C, then edit it to
120.00 with B as payer; verify each share becomes 40.00, A is no longer recorded as the payer, the
net balances match a freshly created 120.00 expense exactly, and no duplicate or stale share
remains.

**Acceptance Scenarios**:

1. **Given** a recorded one-time expense, **When** a member changes only its description, **Then**
   the ledger shows the new description and every amount, share, and balance stays unchanged.
2. **Given** a recorded one-time expense of 90.00 shared by three members, **When** a member changes
   the amount to 120.00, **Then** the shares are recomputed and sum exactly to 120.00, and balances
   and dashboard reflect the new value on the next view.
3. **Given** a recorded one-time expense, **When** a member changes the payer and the participant
   list, **Then** the previous payer, previous participants, and previous shares no longer
   contribute to any total.
4. **Given** a recorded one-time expense, **When** a member switches the split from equal to custom
   amounts, **Then** the saved shares reflect the custom amounts and sum exactly to the amount.
5. **Given** an edit that is invalid (amount with more decimals than the currency allows, empty
   participant list, custom split that does not sum to the amount, participant no longer an active
   member), **When** the member saves, **Then** the change is refused with a clear message and the
   stored expense keeps its previous values.
6. **Given** an expense that has been edited, **When** any member opens it, **Then** they can see
   who last changed it and when.

---

### User Story 2 - Modify a recurring income and see it in the household picture (Priority: P2)

A household receives a regular income — for example the universal child allowance — that is not an
expense. A member records it once as a recurring income: how much arrives, who receives it, who
benefits from it, how often, and from when to when. Each period then produces one occurrence. When
the amount or the end date changes (revaluation, child turning of age, benefit ending), the member
edits the income and the change applies from the current period onward, leaving already elapsed
periods untouched.

**Why this priority**: Income is the counterpart of spending. Without it the household picture only
shows what goes out, and a revaluation forces delete-and-recreate. It is independent of the editing
stories: it can ship alone and immediately be useful.

**Independent Test**: Record a monthly income of 200.00 from January to March, verify exactly three
occurrences appear in the ledger, edit the amount to 250.00, and verify occurrences elapsed before
the save date keep 200.00 while occurrences dated on or after it use 250.00.

**Acceptance Scenarios**:

1. **Given** a family with active members, **When** a member records a recurring income with amount,
   receiver, beneficiaries, frequency, start date, and end date, **Then** exactly one occurrence per
   period is recorded from start through end inclusive.
2. **Given** a recurring income, **When** any member views the transactions list, **Then** income
   occurrences are identifiable as income and can be filtered separately from expenses.
3. **Given** a recurring income in progress, **When** a member edits its amount, beneficiaries, or
   split, **Then** the change applies to occurrences dated on or after the save date and elapsed
   occurrences keep their original figures.
4. **Given** a recurring income, **When** a member brings its end date forward, **Then** occurrences
   after the new end date disappear and elapsed occurrences remain.
5. **Given** a recurring income, **When** a member cancels it, **Then** no further occurrences are
   recorded and past occurrences remain visible.
6. **Given** a recurring income whose end date precedes its start date, **When** the member saves,
   **Then** the definition is refused with a clear message.
7. **Given** a monthly income of 300.00 received by A and shared equally by A, B, and C, **When**
   balances are viewed, **Then** B and C each see their owed amount reduced by 100.00 (net +100.00
   each), A keeps its own 100.00 credit but carries the 300.00 it received (net −200.00), and the
   three net balances still sum to zero.

---

### User Story 3 - Edit an existing mortgage and let the payment plan recalculate (Priority: P3)

A member renegotiates a mortgage or corrects details entered at creation (principal, rate, term,
amortization plan, contribution basis, payer, participants, split). They open the existing mortgage,
change the values, and save. The system recalculates the payment plan so that the remaining
principal and remaining term match the new conditions, while installments already elapsed keep their
recorded principal, interest, and shares. The household then sees an updated remaining principal,
updated future installments, and balances consistent with them.

**Why this priority**: A mortgage is the largest recurring commitment and today a correction
requires cancelling the whole plan. It is the most complex of the three slices and the least
frequent, so it comes last, but it must not require rebuilding history.

**Independent Test**: Create a 120,000.00 French mortgage over 120 months, reach a state where 12
installments have elapsed, change the TAEG, and verify the 12 elapsed installments are exactly
identical in principal, interest, and shares; verify the regenerated future installments' principal
parts sum exactly to the new remaining principal and that remaining term equals the new term minus
elapsed installments.

**Acceptance Scenarios**:

1. **Given** a mortgage with some installments already elapsed, **When** a member changes the TAEG,
   **Then** elapsed installments keep their principal, interest, and shares and installments dated on
   or after the save date are regenerated with the new rate on the remaining principal and remaining
   term.
2. **Given** a mortgage with some installments already elapsed, **When** a member changes the
   contribution basis, **Then** the change applies only to regenerated installments and elapsed
   shares stay as recorded.
3. **Given** a mortgage, **When** a member changes the payer or the participant list, **Then**
   elapsed installments keep the original attribution and future installments use the new one.
4. **Given** a mortgage, **When** a member saves an edit that would produce an impossible plan (new
   principal lower than principal already repaid, term shorter than elapsed installments, invalid
   split, participant no longer active), **Then** the edit is refused with a message naming the
   limiting boundary and the stored mortgage and its schedule stay unchanged.
5. **Given** an edited mortgage, **When** any member opens the mortgage summary, **Then** the
   principal, remaining principal, recomputed interest, family shared obligation, and payer outlay
   all match the stored schedule and sum consistently.
6. **Given** an edited mortgage, **When** balances and the dashboard are viewed, **Then** their
   figures equal the sum of the stored installments, including unchanged elapsed ones.
7. **Given** a mortgage that has been edited, **When** any member opens it, **Then** they can see
   who last changed it and when.

---

### Edge Cases

- Editing an expense that belongs to a recurring series or to a mortgage installment: the single
  occurrence is not editable on its own; the change is made on the series definition or on the
  mortgage, and the system explains this where the edit action would otherwise appear.
- Editing an expense into the future or into a past period: allowed; totals are recomputed for
  every affected period and the dashboard filter reflects it.
- Editing an expense whose payer or participant was removed from the family after the expense was
  recorded: refused, because a removed member can no longer be assigned new shares.
- Editing an expense to the same values (no-op save): accepted, stored data unchanged, and no
  duplicate shares created.
- Two members editing the same record at the same time: the last successful save wins, and the
  record shows who saved last; no partial merge of the two versions occurs.
- Editing a mortgage before any installment has elapsed: the whole schedule is generated from the
  new values.
- Editing a mortgage after every installment has elapsed: the edit is accepted only for descriptive
  fields and otherwise refused because no future installments remain to recalculate.
- Mortgage edit that keeps the same values: accepted without regenerating duplicates.
- Bringing a recurring income's end date to a date already passed: occurrences dated before the save
  date remain (income already due is not removed) and occurrences dated on or after it disappear.
- A recurring income where the receiver is not among the beneficiaries: allowed; the receiver
  carries the whole amount and every beneficiary is credited their share.
- A recurring income whose beneficiaries are all members including the receiver: allowed; the
  receiver's net position improves only by their own share.
- Income amounts that do not divide evenly among beneficiaries: the same documented remainder rule
  as expenses applies so the credited amounts sum exactly to the income amount.
- A family with no income recorded: the income section is empty and balances behave exactly as
  today.
- Editing an income or expense while the family has a single member: allowed, no split conflict.
- Any unsupported currency precision or negative amount in an edit: refused before saving.
- An installment or income occurrence dated exactly on the save date: recalculated, not treated as
  elapsed.
- Changing a mortgage's first due date after installments have elapsed: elapsed installments keep
  their dates and regenerated installments follow the edited first due date advanced by the number
  of elapsed installments.
- An income edit that ends the series earlier than already generated future occurrences: the
  confirmation states how many occurrences and how much will be removed, and elapsed occurrences are
  never removed.

## Requirements *(mandatory)*

### Functional Requirements

**Editing a one-time expense**

- **FR-001**: Members MUST be able to open any recorded one-time expense and modify its description,
  amount, date, payer, participant list, and split, then save the change.
- **FR-002**: Saving an edited expense MUST recompute its shares from the edited values so that the
  shares sum exactly to the edited amount.
- **FR-003**: The previous amount, payer, participant list, and shares MUST be fully replaced, and
  the totals, balances, and dashboard figures MUST equal those of an equivalent expense recorded
  from scratch.
- **FR-004**: Invalid edits — unsupported amount precision, empty participant list, custom split not
  summing to the amount, or an inactive/removed participant — MUST be refused with a clear message
  and MUST leave the stored expense and all totals unchanged.
- **FR-005**: Every record MUST expose who last modified it and when.
- **FR-006**: Any active member of the family MUST be able to edit or delete any record, consistent
  with the existing family-wide trust model.
- **FR-007**: Deleting an edited expense MUST remove its shares from every total, exactly as
  deleting a non-edited expense does.

**Recurring income**

- **FR-008**: Members MUST be able to record a recurring income with a description, an amount, the
  member who receives it, the beneficiaries and their split, a frequency (weekly, monthly, or
  yearly), a start date, and an end date.
- **FR-009**: A recurring income MUST produce exactly one occurrence per period from start through
  end inclusive, and none outside that window.
- **FR-010**: Income occurrences MUST be presented separately from expenses — identifiable in the
  ledger and filterable by kind — and MUST never be counted as a cost.
- **FR-011**: Each income occurrence MUST improve every beneficiary's net position by their
  credited share, MUST correspondingly place the whole amount on the receiving member, and MUST
  leave the sum of all members' net balances at zero to the currency's minor unit. A member who is
  both receiver and beneficiary MUST feel only the net of those two effects.
- **FR-012**: Editing a recurring income MUST allow changing amount, receiver, beneficiaries, split,
  frequency, start date, and end date, and MUST apply only to occurrences dated on or after the
  save date; occurrences dated before it MUST keep their original figures.
- **FR-013**: Members MUST be able to cancel a recurring income; no occurrences after the
  cancellation are recorded and elapsed occurrences remain visible and counted.
- **FR-014**: An invalid income definition (end date before start date, unsupported amount
  precision, empty beneficiary list, invalid split, inactive member) MUST be refused with a clear
  message and MUST NOT change stored occurrences.
- **FR-015**: Recording, editing, and cancelling an income MUST be available to any active member,
  under the same permissions as expenses.
- **FR-016**: Income MUST be recorded only as a recurring definition with a start and an end date;
  a one-off amount MUST be expressed as a definition whose start and end fall within the same
  period.
- **FR-017**: Income MUST be presented in both supported languages, including its labels, empty
  states, and validation messages.

**Editing a mortgage**

- **FR-018**: Members MUST be able to edit an existing mortgage's description, principal, rate,
  term, amortization plan, contribution basis, first due date, payer, participants, and split.
- **FR-019**: On save, the system MUST keep every elapsed installment exactly as recorded — meaning
  every installment whose due date precedes the save date — including its due date, principal part,
  interest part, and shares, and MUST derive the remaining principal as the edited principal minus
  the principal already repaid. An installment dated on the save date is not elapsed.
- **FR-020**: On save, the system MUST regenerate the plan for the remaining term starting at the
  recomputation boundary, such that the regenerated principal parts sum exactly to the remaining
  principal, numbering continues without gaps or duplicates, and the regenerated installments follow
  the edited first due date advanced by the number of elapsed installments.
- **FR-021**: An edit MUST be refused with an explanatory message when it would leave no feasible
  plan: edited principal smaller than the principal already repaid, term shorter than the number of
  elapsed installments, an attempt to change the plan when no future installments remain, invalid
  split, or an inactive/removed payer or participant. A refused edit MUST leave the mortgage and
  every installment unchanged.
- **FR-022**: Changes to contribution basis, payer, participants, and split MUST affect only
  regenerated installments; elapsed installments MUST keep the attribution recorded at the time.
- **FR-023**: After a successful edit, the mortgage summary MUST show the edited conditions, the
  remaining principal, the recomputed total interest (elapsed interest plus regenerated interest),
  the total cost, the family shared obligation, and the payer's actual outlay, all consistent with
  the stored schedule.
- **FR-024**: Editing a mortgage MUST be atomic: either every change and regeneration is stored, or
  nothing is.
- **FR-025**: Every edited mortgage MUST expose who last modified it and when.

**Editing access, confirmations, and consistency**

- **FR-026**: The edit action MUST be reachable from the place where a record is listed or viewed,
  and MUST NOT be offered for records that cannot be edited on their own (recurring occurrences and
  mortgage installments), where an explanation is shown instead.
- **FR-027**: After any edit, balances and dashboard figures MUST equal what a fresh computation
  from the recorded entries produces, so that the sum of members' net balances equals zero to the
  currency's minor unit at all times.
- **FR-028**: Every edit MUST preserve the existing isolation and precision guarantees: records of
  one family are never visible or changeable from another family, and amounts never drift from the
  currency's exact precision.
- **FR-029**: Invalid or unsupported edit states MUST be rejected before saving rather than being
  repaired silently.
- **FR-030**: A single occurrence of a recurring series MUST NOT be editable on its own; an
  occurrence MUST always reflect its series definition, and any deviation MUST be recorded as a
  separate entry.
- **FR-031**: Before a mortgage edit is stored, the system MUST present the recalculated impact —
  the number of installments to regenerate, the resulting installment amount, the new remaining
  principal, and the new total interest — and MUST require explicit confirmation of that impact.
- **FR-032**: Before an income edit or cancellation is stored, the system MUST state how many
  occurrences will be created, regenerated, or removed, and MUST require explicit confirmation when
  any occurrence is removed.
- **FR-033**: Income occurrences MUST be included in the family's data export under a kind distinct
  from expenses and MUST appear in the dashboard breakdown by kind, so exported and displayed totals
  reconcile with balances.
- **FR-034**: When two members save the same record at the same time, the last successful save MUST
  win, the record MUST show the last editor, and no partial merge of the two versions MUST occur.

### Key Entities

- **One-time expense**: A recorded cost with description, amount, date, payer, participants, and
  shares; now editable in place, with last-modified attribution.
- **Recurring income definition**: Description, amount, receiver, beneficiaries and split, frequency,
  start date, end date, and cancellation state; the source of income occurrences.
- **Income occurrence**: One period of an income definition with its date, amount, receiver, and
  credited beneficiaries; present in the ledger, in the export, and in the breakdown by kind.
- **Mortgage**: Principal, rate, term, amortization plan, contribution basis, first due date, payer,
  participants, and split; editable, with remaining values derived from what has elapsed.
- **Installment**: One mortgage occurrence with due date, principal part, interest part, and member
  shares; elapsed installments are immutable, future ones are regenerated on edit.
- **Elapsed entry**: An installment or income occurrence whose date precedes the save date of an
  edit; it is a historical fact that no later edit rewrites.
- **Recomputation boundary**: The save date of an edit; entries dated on or after it are recalculated
  and entries dated before it are elapsed.
- **Change attribution**: Who last modified a record and when, visible to every member.
- **Balance**: Derived per-member paid, owed, and net position, recomputed from records after every
  change.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A member can correct a mis-entered one-time expense in under 30 seconds without
  deleting it, and balances reflect the correction on the next view.
- **SC-002**: In 100% of edits, the sum of all members' net balances equals zero to the currency's
  minor unit afterwards.
- **SC-003**: In 100% of one-time expense edits, balances equal those produced by recording the same
  values as a new expense, with no duplicated or orphaned shares.
- **SC-004**: In 100% of mortgage edits, every elapsed installment's due date, principal, interest,
  and shares are identical to the values before the edit.
- **SC-005**: In 100% of mortgage edits, the regenerated principal parts sum exactly to the remaining
  principal and the total principal parts across elapsed and regenerated installments equal the
  edited principal.
- **SC-006**: A member can record a recurring income and see it in the ledger in under 1 minute.
- **SC-007**: In 100% of recurring-income edits, elapsed occurrences keep their original amount and
  credited beneficiaries.
- **SC-008**: 100% of invalid edits are refused with a message identifying the problem and leave
  totals unchanged.
- **SC-009**: At least 95% of edit attempts succeed on the first try without outside help.
- **SC-010**: Every new label, message, and empty state is available in both supported languages.
- **SC-011**: In 100% of income recording, editing, and cancellation cases, the sum of all members'
  net balances equals zero to the currency's minor unit, and the beneficiaries' credited amounts sum
  exactly to the income occurrence amount.
- **SC-012**: In 100% of mortgage edits, the impact shown before saving matches the stored result —
  same number of regenerated installments, same installment amount, same remaining principal, and
  same total interest.
- **SC-013**: Saving a mortgage edit for a 30-year term completes in under 3 seconds for a family of
  up to 10 members and 5,000 recorded entries.
- **SC-014**: 100% of exported income rows carry an income kind, and exported income totals reconcile
  with the balances shown in the app to the currency's minor unit.

## Assumptions

- Any active family member may edit any record; there is no creator-only restriction, matching the
  existing family-wide trust model.
- Editing applies to whole recurring series and whole mortgages, never to a single occurrence in
  isolation; a one-off deviation is created by recording a separate entry, not by detaching an
  occurrence.
- "Already paid" means elapsed: any installment or income occurrence dated before the save date of
  the edit. Elapsed entries are historical facts and are never rewritten.
- The family currency is fixed at family level and cannot be changed by an edit.
- Income uses the same equal/custom split rules and the same remainder rule as expenses.
- Income occurrences live in the same family ledger as expenses, so one place explains the whole
  household picture.
- One-off incomes are out of scope; the recurring definition is the only income entry point.
- The receiving member is the custodian of the income amount for the family, which is why the
  receiver carries it in the balances while beneficiaries are credited their share.
- No user-chosen effective date is offered: the save date is the single, deterministic boundary for
  every recalculation.
- Performance targets assume a family of up to 10 members and up to 5,000 recorded entries.
- There is no approval workflow and no version history beyond last-modified attribution; edits are
  accepted immediately for every member.
- Notifications to other members about edits are out of scope.
