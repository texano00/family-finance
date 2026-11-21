# Feature Specification: Family Expense Management

**Feature Branch**: `001-family-expense-management`

**Created**: 2026-11-21

**Status**: Draft

**Input**: User description: "Family users invited by email, each with dedicated access; the
family creator is admin and can manage users and nominate other admins; the non-admin role can do
everything except manage family users; add one-time or recurring generic expenses, specifying
start and end for recurring ones; add a special expense type for a mortgage capturing amount,
interest, and whether the division happens before or after interest; dashboard charts showing the
balance of expenses among family members."

## Clarifications

### Session 2026-11-21

- Q: Should mortgage interest count as part of the payer's contribution to the family or stay
  separate? → A: The payer chooses per mortgage: contribution based on principal only, or on total
  cost including interest.
- Q: Which interest rate should the system use to compute mortgage installments? → A: TAEG drives
  the installment and interest calculation.
- Q: Which amortization plans must the mortgage type support? → A: French (constant installment)
  and Italian (constant principal), chosen per mortgage.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Family creation and member onboarding (Priority: P1)

A person creates a family and becomes its first member and administrator. From the member area the
admin invites other people by email address. Each invitee receives a personal, single-use link,
accepts it, and gains dedicated access to that family's finances. Until acceptance the invitation
is pending and grants nothing.

**Why this priority**: Without members and access there is nothing to share. This story is the
gateway for every other capability and is the minimum shippable slice.

**Independent Test**: Create a family, invite a new email, accept the invitation from the generated
link, and confirm the new person lands in the family as a non-admin member with access, while a
second unaccepted invitation grants no access.

**Acceptance Scenarios**:

1. **Given** no family exists, **When** a person creates a family with a name and currency, **Then**
   that person is recorded as its first admin and active member.
2. **Given** an admin invited an email that is not yet a member, **When** the invitee opens the
   link and accepts, **Then** they become an active non-admin member able to view the family data.
3. **Given** an invitation that expired or was already used, **When** the invitee opens the link,
   **Then** access is refused and the invitee is told to request a new invitation.
4. **Given** a pending invitation, **When** a member views the member list, **Then** the invited
   person appears as pending and is not a participant in any expense.

---

### User Story 2 - Roles and member administration (Priority: P2)

Admins manage membership: invite, remove members, promote members to admin, and demote admins.
Non-admin members can do everything inside the family except manage users.

**Why this priority**: Shared finances require explicit trust boundaries. Wrong permissions either
block legitimate work or hand control to the wrong person.

**Independent Test**: With one admin and two members, promote a member to admin and verify the new
admin can invite and remove; verify a non-admin is refused every user-management action while
still being able to create and edit expenses.

**Acceptance Scenarios**:

1. **Given** an admin and a non-admin member, **When** the admin promotes the member, **Then** the
   member gains all admin capabilities.
2. **Given** an admin and a non-admin member, **When** the non-admin tries to invite, remove,
   promote, or demote anyone, **Then** the action is refused and nothing changes.
3. **Given** a family with exactly one admin, **When** that admin tries to demote or remove
   themselves, **Then** the action is refused because a family must always keep one admin.
4. **Given** an active member with recorded expenses, **When** an admin removes them, **Then** they
   lose access immediately and their past shares remain in the balances.

---

### User Story 3 - One-time and recurring generic expenses (Priority: P3)

Members record everyday costs. A generic expense is either one-time or recurring; recurring
expenses require a start date and an end date. Each expense records who paid and which members
share it, and the app tracks each member's paid versus owed totals.

**Why this priority**: This is the day-to-day value of the product and the source of all balances.

**Independent Test**: Record a one-time expense paid by one member and shared by two, verify each
share and net balance; then create a monthly recurring expense from January to March and verify
exactly three occurrences affect balances.

**Acceptance Scenarios**:

1. **Given** three active members, **When** a member records a one-time expense of 90.00 paid by A
   and shared by A, B, and C, **Then** each owes 30.00 and A is recorded as having paid 90.00.
2. **Given** a monthly recurring expense from 2026-01-01 to 2026-03-31, **When** balances are
   viewed, **Then** exactly three occurrences exist: January, February, and March.
3. **Given** a recurring expense, **When** a member changes its amount, **Then** occurrences from
   the change date onward use the new amount and earlier occurrences keep the old amount.
4. **Given** an expense that does not divide evenly among its participants, **When** balances are
   viewed, **Then** the shares sum exactly to the expense amount with a predictable remainder.
5. **Given** an expense, **When** a member defines custom amounts or percentages per participant,
   **Then** the shares reflect those values and still sum exactly to the expense amount.
6. **Given** any set of expenses, **When** balances are viewed, **Then** the sum of all members'
   net balances is zero.

---

### User Story 4 - Mortgage expense (Priority: P4)

Members add a mortgage as a distinct expense type. They record the principal amount, the TAEG, the
term, the amortization plan, and the basis on which the payer's contribution to the family is
computed: principal only, or total cost including interest. The app derives the installment plan
and attributes the chosen amount to the participants.

**Why this priority**: A mortgage is the largest recurring household commitment. Treating it as a
generic expense hides interest cost and misstates each member's real share.

**Independent Test**: Create a mortgage of 100,000.00 with 60,000.00 of interest and "total cost"
basis; verify the family's shared obligation is 160,000.00 and member shares reflect it. Repeat
with "principal only" and verify the family obligation is 100,000.00 while the payer's recorded
outlay remains 160,000.00.

**Acceptance Scenarios**:

1. **Given** a mortgage of 100,000.00 with computed interest of 60,000.00 and basis "total cost",
   **When** the mortgage is saved, **Then** the family's shared obligation is 160,000.00 and the
   participants' shares sum to that amount.
2. **Given** the same mortgage with basis "principal only", **When** the mortgage is saved,
   **Then** the family's shared obligation is 100,000.00, the participants' shares sum to that
   amount, and the payer is still recorded as having paid 160,000.00.
3. **Given** the payer selects the French (constant installment) plan, **When** the schedule is
   generated, **Then** every installment has the same total and the principal parts sum exactly to
   the principal.
4. **Given** the payer selects the Italian (constant principal) plan, **When** the schedule is
   generated, **Then** every installment's principal part is equal, the total installment decreases
   over time, and the principal parts sum exactly to the principal.
5. **Given** the generated schedule does not match the payer's expectations, **When** the payer
   chooses, **Then** the commitment can be recorded as a generic recurring expense instead.

---

### User Story 5 - Balance dashboard (Priority: P5)

Every member opens a dashboard that shows, with charts, how expenses are distributed: how much each
member paid, how much each member's share is, and the resulting net balance (who owes whom and how
much).

**Why this priority**: The purpose of sharing the app is a shared understanding of fairness.
Charts make imbalance visible at a glance; raw numbers require manual interpretation.

**Independent Test**: With a family where member A paid more than their share, open the dashboard
and verify the chart shows A in credit and the others in debt by amounts matching the ledger, with
net balances summing to zero.

**Acceptance Scenarios**:

1. **Given** a family with at least two members and recorded expenses, **When** a member opens the
   dashboard, **Then** a chart shows each member's paid total, share total, and net balance.
2. **Given** the dashboard charts, **When** a member compares them with the expense ledger,
   **Then** every value matches and net balances sum to zero.
3. **Given** the dashboard, **When** the member filters by date range or expense type, **Then** the
   charts and totals reflect only the selected expenses.

---

### Edge Cases

- An invitation is sent to an email already active in the same family: refused as a duplicate.
- An invitation is sent to an email that belongs to another family: refused with an explanation.
- An invitation is accepted twice or after its validity period: refused with a clear message.
- Demoting or removing the last admin: refused; another admin must be promoted first.
- Removing a member who has recorded expenses: historical shares remain and are shown as
  attributable to a former member.
- A recurring expense whose end date precedes its start date: rejected at entry.
- Recurring occurrences on the 29th–31st in shorter months: a single consistent rule is applied and
  documented.
- An expense whose participant list excludes the payer: allowed; the payer's balance still
  reflects the payment.
- Equal shares that do not divide evenly: the remainder is assigned by a single documented rule so
  shares always sum to the total.
- Custom amounts or percentages that do not sum to the expense amount, or that would produce a
  negative share: rejected at entry with a clear message.
- A single-member family: balances are zero and the dashboard shows a neutral state.
- A mortgage rate change or early repayment: out of scope for v1; defining a new mortgage plan
  starts from its effective date.
- "Principal only" basis in a single-participant family: the family obligation equals the principal
  and the payer individually bears all interest.
- A TAEG of zero: both contribution bases produce the same family obligation.
- A TAEG-driven schedule that does not match the bank's cash installments: the payer falls back to
  a generic recurring expense for that commitment.
- Amounts entered with more precision than the family currency allows: rejected at entry.

## Requirements *(mandatory)*

### Functional Requirements

**Family and membership**

- **FR-001**: Any person MUST be able to create a family; the creator MUST become its first active
  member and admin.
- **FR-002**: A person MUST belong to exactly one family at a time.
- **FR-003**: A family MUST have a display name and a single currency chosen at creation.
- **FR-004**: Admins MUST be able to invite people by email address; every invitation MUST be
  personal, single-use, and valid for a limited period.
- **FR-005**: An invitation MUST NOT grant access before acceptance; pending invitees MUST NOT
  count as members or expense participants.
- **FR-006**: Accepting an invitation MUST create an active member with dedicated access to that
  family only.
- **FR-007**: An active non-admin member MUST be able to perform every family action except user
  management.
- **FR-008**: Only admins MUST be able to invite, remove members, promote members to admin, and
  demote admins.
- **FR-009**: A family MUST always retain at least one admin; demoting or removing the last admin
  MUST be refused.
- **FR-010**: Removed members MUST lose access immediately while their recorded shares remain in
  historical balances.
- **FR-011**: All active members MUST be able to view the member list, each member's role, and
  invitation status.

**Generic expenses**

- **FR-012**: Members MUST be able to record a one-time expense with description, amount, date,
  payer, and participant list.
- **FR-013**: Participants MUST default to all active members and MAY be narrowed per expense.
- **FR-014**: Each expense's shares MUST sum exactly to the expense amount; any indivisible
  remainder MUST be assigned by a single documented rule.
- **FR-015**: Members MUST be able to record a recurring expense with description, amount, payer,
  participants, frequency, start date, and end date.
- **FR-016**: A recurring expense MUST produce exactly one occurrence per period from start through
  end, inclusive, and no occurrence outside that window.
- **FR-017**: Amount or recurrence changes MUST apply only to the changed occurrence and future
  occurrences; past occurrences MUST remain unchanged.
- **FR-018**: Members MUST be able to edit or delete expenses, and balances and charts MUST
  recompute accordingly.
- **FR-019**: Expense shares MUST default to an equal split among the selected participants.
- **FR-034**: Members MUST be able to override the default split per expense with custom amounts
  or percentages per participant; the resulting shares MUST sum exactly to the expense amount and
  an invalid split MUST be rejected before saving.

**Mortgage**

- **FR-020**: Members MUST be able to add a mortgage expense with principal amount, TAEG, term,
  amortization plan (French constant installment or Italian constant principal), first installment
  date, payer, participants, and contribution basis.
- **FR-021**: The system MUST derive an installment plan from the TAEG and the selected
  amortization plan, in which the principal parts sum exactly to the principal and each installment
  shows its principal and interest parts.
- **FR-022**: A mortgage MUST declare a contribution basis that determines what the family shares:
  principal only, or total cost (principal plus interest).
- **FR-023**: With the "principal only" basis, participants MUST share the principal amount only;
  the interest MUST remain the payer's own cost, MUST NOT increase any participant's obligation,
  and the payer's recorded outlay MUST still reflect the full amount paid.
- **FR-024**: With the "total cost" basis, participants MUST share the principal plus the computed
  interest, because that total is the payer's effective cost.
- **FR-025**: Changes to TAEG, term, amortization plan, or contribution basis MUST apply to future
  installments only; elapsed installments MUST remain unchanged.
- **FR-026**: Members MUST be able to see, at any date, each member's mortgage totals (paid, owed,
  remaining principal) and the difference between the family's shared obligation and the payer's
  actual outlay.
- **FR-035**: When the generated schedule does not satisfy the payer, the payer MUST be able to
  record the same commitment as a generic recurring expense instead; a manually entered installment
  schedule is not part of the mortgage type.

**Balances and dashboard**

- **FR-027**: The system MUST compute per member the total paid, total owed (share), and net
  balance across all expense types.
- **FR-028**: The sum of all members' net balances MUST equal zero at all times.
- **FR-029**: The dashboard MUST present charts of paid versus owed per member and of net balances
  that show who owes whom.
- **FR-030**: Dashboard figures MUST match the expense ledger exactly for the selected filter
  (period and expense type).
- **FR-031**: Every active member MUST see the same family-wide balances; per-member visibility
  restrictions MUST NOT exist.

**Data integrity**

- **FR-032**: Monetary amounts MUST be recorded exactly to the minor unit of the family currency
  and MUST NOT drift under repeated computation.
- **FR-033**: Occurrences, shares, and balances MUST be derived from recorded expenses so that
  editing or deleting an expense always leaves a consistent state.

### Key Entities

- **Family**: The single shared context that scopes all data; has a name, a currency, and members.
- **Member**: A person with family access; display name, email, role (admin or non-admin), and
  status (invited, active, removed).
- **Invitation**: A personal, single-use request to join; email address, validity period, status.
- **Expense**: A cost recorded in the family; kind (one-time, recurring, mortgage), description,
  amount, date, payer, and participants.
- **Share**: The portion of an expense attributed to one member.
- **Recurring schedule**: Frequency, start date, end date, and the amount valid for each occurrence.
- **Mortgage**: Principal, TAEG, term, amortization plan (French or Italian), first installment
  date, and contribution basis (principal only or total cost); produces a plan.
- **Installment**: A mortgage occurrence with due date, principal part, interest part, and the
  member shares derived from the contribution basis.
- **Balance**: Derived per-member totals of paid, owed, and net position.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A person can create a family and invite the first member in under 2 minutes.
- **SC-002**: An invited person can accept and see family data in under 1 minute from opening the
  invitation link.
- **SC-003**: A member can record a one-time expense in under 30 seconds.
- **SC-004**: In 100% of scenarios the sum of all members' net balances equals zero to the
  currency's minor unit.
- **SC-005**: For any recurring expense, the number of occurrences equals the expected number of
  periods between start and end in 100% of cases.
- **SC-006**: For any mortgage, generated principal parts sum exactly to the principal and total
  interest matches the TAEG computation within one minor unit.
- **SC-007**: A family of 5 members with 5,000 expenses displays dashboard charts within 2 seconds.
- **SC-008**: 100% of user-management actions attempted by non-admins are refused with a clear
  message.
- **SC-009**: A member can determine who owes whom and by how much within 10 seconds of opening the
  dashboard.
- **SC-010**: 100% of invitations are traceable in the member list from pending to accepted or
  expired.
- **SC-011**: Both amortization plans generate the expected number of installments for the term in
  100% of cases, with the last installment adjusted so principal parts sum exactly to the
  principal.
- **SC-012**: Changing the contribution basis moves the family's shared obligation between principal
  and total cost by exactly the computed interest, in 100% of cases.

## Assumptions

- One family per person in v1; belonging to multiple families is out of scope.
- All active family members can see all family data; there is no per-member privacy.
- Invitations require an email address. When outbound email is unavailable (the self-hosted
  default), the admin can copy the personal invitation link manually.
- Equal split among selected participants is the default; custom amounts or percentages per
  participant are an explicit per-expense override.
- Recurring frequency options are weekly, monthly, and yearly; monthly is the default.
- Mortgages use a fixed TAEG, one of two amortization plans, and a payer-chosen contribution
  basis at creation; variable rates, early repayment, and manually entered schedules are out of
  scope.
- The TAEG entered by the payer drives the schedule. Because TAEG includes fees, generated
  installments may differ from the bank's cash installment; in that case the generic recurring
  expense fallback applies.
- A family has one currency chosen at creation; currency conversion is out of scope.
- Notification emails beyond invitations (for example reminders) are out of scope.
- Mobile browsers are supported; native mobile applications are out of scope.
- Accounts are created by self-service signup when a person creates a family, or by accepting an
  invitation; there is no pre-existing account system.
