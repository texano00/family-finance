# FamilyFinance

**A privacy-first, self-hosted family finance app that runs on your own PC or home server.**

FamilyFinance helps a household track shared expenses, recurring bills, income, a mortgage and who
owes what, without sending financial data to a third-party cloud service.

## Why I built it

1. **Privacy first.** FamilyFinance runs entirely on your own hardware. Its data lives in a single
   SQLite file that you own and can back up, inspect or delete at any time. There is no cloud
   account, no hosted backend, no analytics and no tracking. The app only makes outbound network
   requests when you explicitly configure email delivery or one of the optional integrations.
2. **Custom / unofficial integrations.** Real household bills often live behind provider portals
   that do not offer a public API. FamilyFinance includes unofficial, personal-use integrations for
   **Eni Plenitude** electricity bills, **CoopAlleanza** supermarket receipts and **UnipolMove**
   toll-road invoices, so those expenses can be ingested automatically into the same shared family
   ledger, with their original PDFs or receipts one click away.

> [!WARNING]
> The Eni Plenitude, CoopAlleanza and UnipolMove integrations are **unofficial and not affiliated
> with, endorsed by or supported by those companies**. They use provider web flows and endpoints
> that may change or break at any time. Use them only with accounts you are allowed to access, and
> follow the providers' terms of service. See [Custom integrations](#custom--unofficial-integrations)
> below.

## Screenshots

All screenshots below use synthetic demo data and contain no real personal or financial
information.

### Dashboard and balances

Family totals, shared spending trends, per-member charts and a projection of when balances reach
breakeven.

![FamilyFinance dashboard with family totals and spending charts](docs/screenshots/home.png)

![Per-member spending chart with interactive legend filters](docs/screenshots/member-trend.png)

![Breakeven projection chart using future scheduled entries](docs/screenshots/breakeven.png)

### Unified ledger and automatic ingestion

One ledger for manual expenses, recurring costs, mortgage installments, income and imported
provider entries. Manual expenses can be edited or deleted; imported entries show their source badge
and a **View PDF** link.

![Expenses ledger with manual entries, CoopAlleanza receipts and an Eni Plenitude bill](docs/screenshots/expenses.png)

### Mortgage, income and integrations

![Mortgage detail page with principal, interest share and amortization schedule](docs/screenshots/mortgage.png)

![Recurring and one-time income definitions](docs/screenshots/income.png)

![Settings page with Eni Plenitude and CoopAlleanza integration configuration](docs/screenshots/integrations.png)

## Features

- **Family membership** — sign up, create a family and invite members by email or shareable link.
  Admins manage roles; every family always keeps at least one admin.
- **Shared expenses** — record a payer, participants and an equal or custom split. Amounts are
  stored as integer minor units so allocation never drifts. Only manually entered expenses can be
  edited or deleted.
- **Recurring expenses** — materialize occurrences over a date window. Editing a recurrence only
  regenerates future occurrences; history is never rewritten.
- **Income** — record recurring or one-time income received by a member on behalf of the family.
  Income credits the beneficiaries, reduces the receiver's net position and keeps family balances
  at zero.
- **Mortgage tracking** — French/Italian amortization, principal and interest breakdown, optional
  shared-interest percentage, edit/delete for future installments, and separate tracking of the
  payer's actual outflow. Only installments already due count in the current creditor/debtor state.
- **Balances and charts** — derived balances (verified to sum to zero), family and per-member
  trends, legend filtering, paid/share breakdowns and a breakeven forecast based on scheduled future
  entries.
- **Custom integrations** — automatic ingestion of Eni Plenitude bills, CoopAlleanza receipts and
  UnipolMove toll invoices as shared family expenses, with payer/participant configuration,
  background scheduling, manual sync and stored PDFs.
- **Own your data** — CSV transaction export, full SQLite database export, online SQLite backups and
  a health endpoint.
- **English and Italian UI** — localized with `next-intl` and validated for catalog parity.

## Privacy and security

- **Local by design.** The database is one SQLite file at `DATABASE_PATH`, using WAL mode. There is
  no external database, cache, queue or cloud storage.
- **No telemetry.** FamilyFinance has no analytics, crash reporting, advertising or tracking
  scripts. The application does not call external services unless you enable SMTP or an integration.
- **Encrypted integration secrets.** Provider credentials and temporary session cookies are stored
  encrypted at rest with AES-256-GCM, keyed from `SESSION_SECRET`. Password fields are never shown
  back in the UI.
- **Session and app security.** Passwords are hashed with Argon2; session cookies are signed with
  `SESSION_SECRET`; cookies are marked `Secure` when `APP_URL` uses HTTPS.
- **Keep `SESSION_SECRET` safe and stable.** It protects sessions and stored integration secrets.
  If you change it, existing sessions expire and stored provider credentials/sessions must be
  re-entered. Never commit your `.env` file or database to version control.
- **Back up regularly.** Use `npm run db:backup` or export the database from Settings. Treat
  integration session cookies and exported database files as sensitive secrets.

## Custom / unofficial integrations

These integrations exist because provider portals do not offer a supported public API for this
use case. They are designed for a single household running its own instance.

### Eni Plenitude

- Configure the Eni Plenitude username/password, update frequency, payer and participants in
  **Settings**.
- A background scheduler imports new bills automatically as shared expenses. Descriptions include
  the bill reference period, and each imported expense keeps its original PDF behind **View PDF**.
- Use **Force update now** to run a sync immediately and see the last run status, imported count
  and any error.
- Credentials are encrypted locally with `SESSION_SECRET` and reused across syncs.

### CoopAlleanza

- Coop login requires a reCAPTCHA, so automatic login is not possible. Instead, sign in through your
  browser and paste the temporary session cookies exported from that browser into **Settings**.
- The session expires after roughly 30–40 minutes of inactivity. While it is valid, the scheduler
  can import digital receipts automatically; when it expires, paste fresh cookies and use
  **Force CoopAlleanza update now** to align historical data.
- Receipts are imported as shared expenses with store and date in the description, and the original
  receipt PDF is available via **View PDF**.
- The session cookie is a sensitive credential. It is stored encrypted locally and never shared by
  FamilyFinance.

### UnipolMove

- Configure your UnipolMove username/password (or set `UNIPOLMOVE_USERNAME` and
  `UNIPOLMOVE_PASSWORD` in the environment and leave the fields blank), update frequency, payer and
  participants in **Settings**.
- The integration logs in, reads your toll contract invoices and imports each new invoice as a
  shared expense whose description carries the toll competence month. Each imported expense keeps
  its original invoice PDF behind **View PDF**.
- Credentials are encrypted locally with `SESSION_SECRET` and reused across syncs.

All integrations are **unofficial**. Provider pages, endpoints or anti-automation measures can
change without notice and may break a sync until the integration is updated. You are responsible
for using your own accounts and for complying with the providers' terms.

## Quick start (local)

Requires **Node.js 22 or newer**.

```bash
npm install
cp .env.example .env        # set SESSION_SECRET and APP_URL
npm run db:migrate
npm run dev                 # http://localhost:3000
```

Open `http://localhost:3000`, sign up, create your family and invite the other members. Without
SMTP, invitation emails are not sent; the member list shows a copyable invitation link instead.

`SESSION_SECRET` must be at least 32 random characters. Keep it stable between restarts.

## Environment variables

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `DATABASE_PATH` | yes | `<repo>/data/app.sqlite` locally, `/data/app.sqlite` in the container | SQLite database file |
| `SESSION_SECRET` | yes | — | Session signing and encryption key; at least 32 characters |
| `APP_URL` | yes | `http://localhost:3000` | Base URL used in invitation links and cookie security |
| `SMTP_HOST` | no | — | Enables invitation emails |
| `SMTP_PORT` | no | `587` | SMTP port |
| `SMTP_USER` | no | — | SMTP username |
| `SMTP_PASSWORD` | no | — | SMTP password |
| `SMTP_FROM` | no | — | Sender address |
| `UNIPOLMOVE_USERNAME` | no | — | Default UnipolMove integration username |
| `UNIPOLMOVE_PASSWORD` | no | — | Default UnipolMove integration password |
| `PORT` | no | `3000` | Container listen port |
| `HOSTNAME` | no | `0.0.0.0` | Container bind address |

## Self-hosting with Docker

A container image is published to `ghcr.io/texano00/family-finance` for `linux/amd64` and
`linux/arm64`, with `latest`, `sha-<short>` and release tags. Pin a version tag for production
instead of `latest`.

```bash
# from the repository root
cat > .env <<'EOF'
SESSION_SECRET=replace-with-at-least-32-random-characters
APP_URL=http://localhost:3000
EOF

# If the GHCR package is private, authenticate once before pulling
# echo "$GHCR_TOKEN" | docker login ghcr.io -u <github-user> --password-stdin

docker compose pull
docker compose up -d --force-recreate
docker compose ps          # wait for "healthy"
```

The database lives in the `personal-finance-data` volume at `/data/app.sqlite`. Migrations run
automatically when the container starts. TLS is intentionally left to your reverse proxy; point
`APP_URL` at the public address. See [`docs/deployment.md`](docs/deployment.md) for the complete
quickstart, upgrade, backup and restore procedures.

## Scripts

```bash
npm run dev                 # development server
npm run build               # production build
npm run start               # production server
npm run lint                # ESLint
npm run typecheck           # TypeScript strict check
npm test                    # unit and integration tests (Vitest)
npm run check:i18n          # verify English/Italian message catalog parity
npm run db:migrate          # apply SQLite migrations
npm run db:backup           # timestamped SQLite online backup under data/backups
npm run seed:demo           # 5 members and 5,000 expenses into an empty database
```

> [!NOTE]
> `npm run seed:demo` is intended for an empty development database only. Do not run it against your
> real family database.

## How it works

- **Money and balances** — amounts are integer minor units; balances are derived on read and a
  non-zero family sum raises an error instead of showing incorrect numbers.
- **Expenses and splits** — an expense records its payer, participants and shares. Shares must sum
  exactly to the total. Manual one-time expenses can be edited or deleted; generated occurrences and
  imported entries stay managed by their source.
- **Recurring schedules** — occurrences are materialized for the configured window. Edits update
  only future occurrences.
- **Income** — income occurrences credit beneficiaries and reduce the receiver's net position, so
  family balances remain zero-sum and income appears alongside expenses in the unified ledger.
- **Mortgages** — installment schedules split principal and interest; principal is always shared,
  while the interest share percentage controls how much interest counts toward family balances.
  Balances are calculated as of today, so future installments do not create a creditor/debtor state
  before they are due. The dashboard's breakeven projection uses future scheduled entries when
  available and recent averages otherwise.
- **Dashboard** — family and member spending series, balance evolution, paid/share bars, net
  position and breakeven projection are computed server-side and rendered with Recharts.
- **Integrations and scheduler** — a Node-only background scheduler checks due Eni Plenitude,
  CoopAlleanza and UnipolMove syncs every few minutes. Syncs are idempotent, store provider
  identifiers and keep original PDFs for inspection.
- **Exports and health** — `GET /api/export/transactions` returns CSV shares,
  `GET /api/export/database` returns a complete SQLite copy, and `GET /api/health` returns `200`
  when the database is readable.

## Project layout

```text
src/app          pages, route handlers and server actions
src/server       auth, database, services, repositories and integration clients
src/lib          money, dates, currencies and other pure utilities
src/i18n         locale configuration and message catalog loading
messages         English and Italian message catalogs
tests            unit and integration tests
specs            feature specifications, plans, contracts and tasks
docs             deployment guide and screenshots
scripts          migration helpers, demo seed, backup and i18n checks
```

## Testing

```bash
npm run lint
npm run typecheck
npm run check:i18n
npm test
```

The test suite covers allocation, amortization, recurrence, balances, money formatting, i18n
parity, authentication, households, expenses, income, mortgages, dashboard/breakeven calculations
and all integration clients.

## Disclaimer

FamilyFinance is a personal, self-hosted project and is not financial advice. You are responsible
for your own data, backups, server security, provider accounts and compliance with applicable terms
and laws. Eni Plenitude, CoopAlleanza, UnipolMove and any other third-party names are used only to
identify the services accessed by the optional integrations; this project is not affiliated with or
endorsed by them. Use the integrations at your own risk.
