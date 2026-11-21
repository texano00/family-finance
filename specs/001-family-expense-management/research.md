# Research: Family Expense Management

**Date**: 2026-11-21 | **Plan**: [plan.md](./plan.md) | **Spec**: [spec.md](./spec.md)

All Technical Context unknowns are resolved below. No `NEEDS CLARIFICATION` remains.

## R1. Application framework and runtime

- **Decision**: One Next.js 15 application (App Router, React Server Components) on Node.js 22,
  TypeScript strict mode, deployed as a single container.
- **Rationale**: Satisfies Principle I directly: one build, one process, one dependency graph.
  Server components keep financial data on the server; route handlers cover the small API surface
  needed for exports and form submissions.
- **Alternatives considered**: Separate React SPA + Express API (two artifacts, violates
  Principle I); Remix (comparable, but Next.js is the conventional choice and the stack already
  ratified in the constitution).

## R2. Persistence and migrations

- **Decision**: SQLite file via `better-sqlite3` in WAL mode, accessed through Drizzle ORM;
  schema changes only through drizzle-kit migrations committed to `src/server/db/migrations` and
  applied at startup.
- **Rationale**: Principle IV requires forward-only migrations and a single-file backup. WAL gives
  concurrent reads with one writer, which is sufficient at household scale.
- **Alternatives considered**: Prisma (heavier engine, extra binary, less transparent SQL);
  raw SQL with a hand-rolled migrator (more code, no type safety); Postgres (extra service,
  violates Principle I).

## R3. Money representation and rounding

- **Decision**: Store all amounts as integer minor units (`INTEGER`), validated to be within
  `Number.MAX_SAFE_INTEGER`. Parse and format in `src/lib/money.ts`. Arbitrary-precision decimal
  math (`decimal.js`) is used only for rate/amortization calculations, then rounded to minor units.
- **Rationale**: Principle III forbids binary floating point on money. Integers make sums exact
  and make the zero-sum balance invariant testable.
- **Alternatives considered**: `DECIMAL` text columns (correct but slower aggregation and easy to
  misuse); floats (prohibited).

## R4. Split and remainder allocation

- **Decision**: Equal split by default. Remainder cents are distributed by the largest-remainder
  method, ties broken by membership creation order (oldest first). Custom amounts must sum exactly
  to the expense amount; custom percentages are converted to amounts with the same
  largest-remainder method.
- **Rationale**: Deterministic, reproducible (Principle III), and sums are guaranteed to equal the
  expense amount (FR-014, FR-034).
- **Alternatives considered**: Rounding each share independently (sum drifts); arbitrary remainder
  assignment (non-reproducible).

## R5. Recurring expense materialization

- **Decision**: Materialize occurrences as real expense rows when a recurring group is created.
  Editing the group deletes unelapsed future occurrences and regenerates them from the new
  definition; elapsed occurrences are never touched. Ending a group deletes only future
  occurrences and marks the group canceled.
- **Rationale**: FR-016 and FR-017 require exact occurrence counts and future-only edits. Material
  rows make balances a simple aggregation and make per-occurrence corrections possible.
- **Alternatives considered**: Deriving occurrences on read from an effective-dated definition
  (complex bidirectional date math, harder to test); a single "recurring commitment" row (cannot
  express per-occurrence corrections or FR-016 counts).

## R6. Calendar rules for recurrence

- **Decision**: Weekly occurrences add 7 days. Monthly and yearly occurrences keep the start
  day-of-month, clipped to the month length (31 Jan → 28/29 Feb → 31 Mar), so dates do not drift.
  Yearly uses month/day with the same clipping. End date is inclusive.
- **Rationale**: Prevents the common drift bug (`date-fns` addMonths chains) and gives one
  documented rule for the spec edge case.
- **Alternatives considered**: Always using the last day (wrong for the 15th); letting dates drift
  (surprising balances).

## R7. Mortgage schedule and TAEG

- **Decision**: The payer enters principal, TAEG, term in months, first due date, plan, and
  contribution basis. The monthly rate is derived from TAEG as an effective annual rate:
  $i = (1 + TAEG)^{1/12} - 1$. French plan: level installment
  $R = P \cdot i / (1 - (1+i)^{-n})$. Italian plan: constant principal $P/n$ with interest on the
  outstanding balance. Installments are rounded to minor units and the final installment absorbs
  the residual so principal parts sum exactly to the principal.
- **Rationale**: Uses TAEG as clarified and keeps principal reconciliation exact (SC-006, SC-011).
- **Alternatives considered**: Nominal TAN/12 conversion (not what was clarified); unrounded
  installments (cannot be paid).

## R8. Mortgage contribution basis and the dual ledger

- **Decision**: Each installment produces one family expense whose amount is the *shared*
  obligation: principal for `principal_only`, principal + interest for `total_cost`. The payer's
  actual outlay is stored separately on the installment row for reporting. Net balances are
  computed only from shared amounts, so the zero-sum invariant holds; the difference between
  outlay and shared amount is shown in the mortgage summary (FR-026).
- **Rationale**: FR-023 requires the payer's outlay to reflect the full payment while FR-028
  requires family balances to sum to zero. Two figures, one shared ledger, keeps both true.
- **Alternatives considered**: Recording interest as a payer-only self-expense (inflates totals,
  confusing); ignoring outlay (contradicts FR-023).

## R9. Authentication and sessions

- **Decision**: Self-service signup creates an account (email, display name, password hashed with
  Argon2id) for family creation; invitation acceptance creates an account the same way.
  Database-backed sessions with a random ID in an HttpOnly, SameSite=Lax, Secure cookie; 30-day
  sliding expiry; logout deletes the session row.
- **Rationale**: FR-001 needs a creator with no invitation, and FR-006 needs invitation-created
  access. Database sessions make logout and removal immediate (FR-010).
- **Note**: The original assumption "authentication begins with invitation acceptance" was
  incomplete; the spec has been corrected to include self-service signup for family creation.
- **Alternatives considered**: Auth.js (extra abstraction over the same primitives); JWT-only
  sessions (cannot be revoked on member removal without a denylist).

## R10. Invitations

- **Decision**: 32-byte random token shown once in the link, stored only as SHA-256 hash; expiry 7
  days; single use; revocable by admins; status derived from timestamps. Duplicate invitations to
  an active member or another family's user are rejected (409).
- **Rationale**: Single-use hashed tokens limit exposure and satisfy the invitation edge cases.
- **Alternatives considered**: Storing plaintext tokens (leak risk); reusable links (violates
  single-use requirement).

## R11. Email delivery

- **Decision**: Nodemailer with SMTP configured by environment variables. When SMTP is not
  configured, invitation creation returns the invite URL and the admin UI shows a copy button.
- **Rationale**: FR-004 + the self-hosted assumption require invitations to work without an email
  provider.
- **Alternatives considered**: A hosted email API (third-party data flow, prohibited by
  Principle II).

## R12. Household scoping enforcement

- **Decision**: Every repository function takes `householdId` as its first parameter; services
  obtain it from the session, never from request bodies or URLs. Route handlers resolve the
  session first and return 401/403 before touching data. A unit test asserts that a membership
  from household A cannot read or mutate household B records (404).
- **Rationale**: Principle II requires scoping at the data-access layer, not the UI.
- **Alternatives considered**: SQLite row-level security (not available); UI-level filtering
  (violates the principle).

## R13. Charts

- **Decision**: Recharts bar charts (paid vs owed per member, net balances) rendered from
  server-computed aggregates; no client-side financial aggregation.
- **Rationale**: One calculation path (server) keeps charts and ledger consistent (FR-030) and
  avoids floating-point math in the browser.
- **Alternatives considered**: Hand-rolled SVG (more code); Chart.js (larger bundle).

## R14. Validation and shared schemas

- **Decision**: Zod schemas in `src/lib/validation` used by both server handlers and client forms;
  monetary and date parsing goes through `src/lib/money.ts` and `src/lib/dates.ts`.
- **Rationale**: One source of validation rules prevents server/client drift and keeps FR-032
  enforcement in one place.
- **Alternatives considered**: Duplicated form and server validation (drift); a full form library
  with its own schema language (extra dependency, Principle V).

## R15. Backup, export, and restore

- **Decision**: CSV export streams the transaction ledger; database export returns a consistent
  copy produced with SQLite's online backup API. A `pnpm db:backup` script writes a timestamped
  copy to `data/backups`; restore is documented as replacing the file while the app is stopped.
- **Rationale**: Principle IV requires both an open-format export and a supported backup path.
- **Alternatives considered**: Filesystem copy while running (corrupt copy under WAL); dump-only
  export (slower restore).

## R16. Testing strategy

- **Decision**: Vitest unit tests for money, allocation, amortization (both plans, zero TAEG,
  final-installment residual), recurrence (month-end clipping, inclusive end date, future-only
  edits), balance aggregation (zero-sum, removed members), and household scoping. Integration
  tests exercise route handlers against in-memory SQLite. Optional Playwright smoke test covers
  signup → invite → accept → record expense → dashboard.
- **Rationale**: The constitution requires unit tests for main functionality; these are the
  failure-prone, silent-error paths named in Principle III.
- **Alternatives considered**: E2E-only coverage (slow, poor localization of failures); no
  integration tests (SQL and scoping bugs escape unit coverage).

## R17. Time and dates

- **Decision**: Expense dates and due dates are calendar dates stored as ISO `YYYY-MM-DD`;
  timestamps (`created_at`, `expires_at`, `joined_at`) are UTC instants. Display uses the browser
  locale; no per-family timezone setting in v1.
- **Rationale**: Household accounting is calendar-based; adding timezones is YAGNI for v1
  (Principle V).
- **Alternatives considered**: Storing local midnights as instants (DST bugs); per-family timezone
  (deferred until a real need appears).

## R18. Build, CI, and deployment

- **Decision**: pnpm scripts `dev`, `build`, `lint`, `typecheck`, `test`, `db:migrate`, `db:backup`.
  CI runs lint + typecheck + unit/integration tests + build on every pull request. Dockerfile is a
  multi-stage Node 22 build with a `/data` volume.
- **Rationale**: Matches the constitution's quality gates and single-container requirement.
- **Alternatives considered**: Running migrations on every request (racy); external migration job
  (extra deployment artifact).
