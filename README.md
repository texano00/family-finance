# FamilyFinance

A self-hosted family finance monolith: invite-only membership with admin/member roles, one-time and
recurring expenses, a mortgage expense type with French/Italian amortization, and a dashboard with
per-member and family charts that show how costs are shared and how balances evolve over time.
Governance lives in `.specify/memory/constitution.md`.

## Stack

- Next.js 15 (App Router), React 19, TypeScript strict
- SQLite (WAL) through Drizzle ORM; migrations in `src/server/db/migrations`
- Vitest for unit and integration tests

## Setup

```bash
npm install
cp .env.example .env        # set SESSION_SECRET and APP_URL
npm run db:migrate
npm run dev                 # http://localhost:3000
```

Environment:

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_PATH` | yes | SQLite file (default `<repo>/data/app.sqlite`; use an absolute path such as `/data/app.sqlite` in a container) |
| `SESSION_SECRET` | yes | Session cookie secret |
| `APP_URL` | yes | Base URL used in invitation links |
| `SMTP_*` | no | Invitation emails; without it copy the link shown after inviting |

## Deployment

The container image is published to `ghcr.io/texano00/family-finance` (`latest`, `sha-*`, and
release tags). See `docs/deployment.md` for the Docker Compose quickstart, upgrade, backup, and
restore procedures. GHCR packages start private: set the package to public once (Packages →
family-finance → Settings → Change visibility) or run `docker login ghcr.io` before pulling.

## Scripts

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run db:migrate
npm run db:backup           # timestamped copy under data/backups
npm run seed:demo           # 5 members and 5,000 expenses into an empty database
```

## How it works

- **Membership**: sign up, create a family, then invite people by email. The creator is the first
  admin; admins manage roles; everyone else can do everything except user management. The last
  admin can never be demoted or removed.
- **Expenses**: every expense records a payer, participants, and a split (equal by default, or
  custom amounts/percentages that must sum exactly). Amounts are stored as integer minor units.
  Only manually entered expenses can be edited or deleted; the ledger can filter to manual entries
  only.
- **Recurring**: occurrences are materialized as expense rows for the whole start/end window. Edits
  regenerate only future occurrences; the past is never rewritten.
- **Income**: a member can record recurring or one-time income received on behalf of the family
  (for example a state bonus). Occurrences credit the beneficiaries and reduce the receiver's net
  position, keeping family balances at zero, and appear in the unified ledger and dashboard.
- **Eni Plenitude integration**: configure credentials, sync frequency, payer and participants in
  Settings. A background job imports new bills automatically as expenses with a reference-month
  description and a stored invoice PDF reachable via "View PDF".
- **CoopAlleanza integration**: same settings as Eni Plenitude plus a temporary session cookie field
  (Coop login requires reCAPTCHA). Paste fresh cookies and run "Force update now" to import
  receipts and PDFs, typically to align historical data.
- **Mortgage**: enter principal, TAEG, term, plan, and how much of the interest counts toward the
  family balance (0%, 100%, or any intermediate percentage). Principal is always shared among the
  participants; the payer's actual outlay is tracked separately so family balances always sum to
  zero. Balances count actual entries as of today, so only installments already due contribute to
  the creditor/debtor state; the home dashboard projects with future scheduled installments when
  the family will reach breakeven. Existing mortgages can be edited (future installments are
  recalculated while elapsed ones stay frozen) or deleted. If the generated schedule does not match
  the bank, record the commitment as a recurring expense instead.
- **Balances**: derived on read; a non-zero sum raises an error instead of showing wrong numbers.
- **Exports**: `/api/export/transactions` (CSV) and `/api/export/database` (SQLite copy).
- **Health**: `GET /api/health` returns `200` when the database is readable.

## Backups

`npm run db:backup` writes `data/backups/personal-finance-<timestamp>.sqlite` using the SQLite
online backup API. Restore by stopping the app, replacing `data/app.sqlite` with the backup, and
starting again.

## Project layout

```text
src/app          pages and route handlers
src/server       db, auth, services, repositories
src/lib          money, dates, currencies (pure, unit-tested)
tests            unit and integration tests
specs            feature specifications, plans, and tasks
```

# family-finance
# family-finance
