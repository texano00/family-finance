# Quickstart: Container Release and Italian/English Localization

**Date**: 2026-11-21 | **Plan**: [plan.md](./plan.md) | **Spec**: [spec.md](./spec.md)

Validation guide for both halves of the feature. Implementation detail belongs in `tasks.md`.

## Prerequisites

- Node.js 22 LTS, pnpm 9+
- Docker with Compose v2 (for image and deployment checks)
- `gh` CLI authenticated (to inspect packages and runs)
- The family app from feature 001 running locally with at least two members

## Setup

```bash
pnpm install
cp .env.example .env
pnpm db:migrate
pnpm dev
```

## Automated checks

```bash
pnpm lint
pnpm typecheck
pnpm check:i18n        # parity, ICU validity, argument parity, dead keys
pnpm test              # unit + integration, includes i18n and health tests
pnpm build
actionlint .github/workflows/*.yml
docker compose config -q
```

All must pass before merge (FR-008, FR-014).

## Localization scenarios

### Browser default

1. Set the browser's primary language to Italian, open the app while signed out.
2. **Expected**: interface in Italian; `Content-Language: it`.
3. Change the browser to French, clear cookies, reload.
4. **Expected**: interface in English.

### Switching and persistence

1. Sign in as a member with English selected.
2. Open `/dashboard`, start typing in a filter field, switch to Italian from the header.
3. **Expected**: text switches within one second, the field keeps its value, no page reload.
4. Sign out, sign in again. **Expected**: Italian.
5. Sign in as a different member who never chose a language on the same browser.
6. **Expected**: their language wins over the browser cookie, not the first member's choice.

### Completeness sweep

1. Visit every screen in both languages: signup, login, invite, onboarding, dashboard, expenses
   (list/new/detail), recurring, mortgage (list/new/detail), members, settings.
2. **Expected**: no English text in Italian mode, no raw keys, no missing labels; validation
   messages, confirmations, and empty states translate too (SC-004).
3. Trigger validation failures (amount precision, share sum, end before start, last admin).
4. **Expected**: messages in the active language; the underlying error lives in the client-side
   mapping, not in server prose.

### Formatting

1. In Italian, open an expense of 1234.56 EUR dated 2026-11-21.
2. **Expected**: `1.234,56 €` and a date ordered day/month (`21 nov 2026`).
3. Switch to English. **Expected**: `€1,234.56` and `Nov 21, 2026`; the stored amount is unchanged.
4. Open the mortgage schedule. **Expected**: percentage uses the locale separator (for example
   `3,45%` in Italian) while the stored rate remains 345 basis points.

### Invitation email

1. With SMTP configured and the inviter in Italian, invite a new address.
2. **Expected**: Italian subject and body naming the family, the inviter, and the expiry.
3. Invite an existing member who prefers English.
4. **Expected**: English email.
5. Remove SMTP configuration and invite again.
6. **Expected**: the UI shows the copy-link fallback and the link still works.

## Image and pipeline scenarios

### Default branch publication

1. Merge a change to `main`.
2. Open the Actions run; wait for `quality` then `image`.
3. **Expected**: run summary lists the commit, `sha-<short>`, `latest`, digest, and platforms.
4. Pull both tags and compare digests:

```bash
docker pull ghcr.io/<owner>/<repo>:sha-<short>
docker pull ghcr.io/<owner>/<repo>:latest
docker inspect --format '{{index .RepoDigests 0}}' ghcr.io/<owner>/<repo>:latest
```

**Expected**: same image, pullable after `docker login ghcr.io` with a `read:packages` token (the
package is private), within 15 minutes of the merge (SC-006).

### Version tag publication

1. `git tag v1.4.0 && git push origin v1.4.0`
2. **Expected**: `1.4.0` and `1.4` tags appear, pointing to the same digest as `sha-<short>`
   (SC-007).
3. Push a tag `release-test` (not semver).
4. **Expected**: no publication; the run still validates.

### Failure gating

1. On a throwaway branch, break a unit test and push.
2. **Expected**: `quality` fails, `image` never runs, no new tag appears (SC-008).
3. Break only the arm64 build (for example, an amd64-only binary) and run the workflow manually.
4. **Expected**: the job fails and no amd64-only manifest is published.

### Pull request from a fork

1. Open a PR from a fork.
2. **Expected**: the image builds with `push: false`; no registry write occurs; no secret is needed.

### Secret hygiene

```bash
docker run --rm --entrypoint sh ghcr.io/<owner>/<repo>:latest -c 'env | sort'
```

**Expected**: only non-sensitive runtime values from the Compose configuration; no tokens, no
`.env` contents (SC-012).

## Compose scenarios

### Fresh install

1. On a clean machine with Docker, create `.env` with `SESSION_SECRET` (32+ random bytes) and
   `APP_URL`.
2. Follow `docs/deployment.md`, then `docker compose up -d`.
3. **Expected**: `docker compose ps` shows `healthy` within 60 seconds; signup works; total time
   under 10 minutes (SC-009, SC-011).

### Restart and upgrade persistence

1. Record an expense, then `docker compose down && docker compose up -d`.
2. **Expected**: the expense is still there (SC-010).
3. Change the image tag to a newer published version, `docker compose pull && docker compose up -d`.
4. **Expected**: healthy again, data intact, migrations applied at start.

### Backup and restore

```bash
docker compose exec app node scripts/backup-db.js
ls -l ./data/backups
```

**Expected**: a timestamped file appears; restoring it while the container is stopped brings the
data back.

### Documentation drift

1. Compare the variables in `docs/deployment.md` with `docker-compose.yml`.
2. **Expected**: identical names and required/optional status (FR-028); CI enforces this.

## Troubleshooting

| Symptom | Check |
|---|---|
| UI still English for a signed-in member | `users.language` set? Account language beats the cookie |
| Italian text missing on one screen | `pnpm check:i18n` names the key |
| Amounts formatted in the wrong currency | The formatter must receive the family currency, not the locale |
| Health check fails | `/api/health` returns 503 when the database is not readable; check `/data` permissions |
| Registry push rejected | Workflow permissions `packages: write` and the fork guard |
| Compose starts but is unreachable | `HOSTNAME=0.0.0.0`, port mapping, and `APP_URL` |
