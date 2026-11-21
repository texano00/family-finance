---

description: "Task list for container release and Italian/English localization"
---

# Tasks: Container Release and Italian/English Localization

**Input**: Design documents from `specs/002-container-release-i18n/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included because the constitution requires unit tests for main functionality and FR-008
requires catalog validation to fail the build. Write the US1 tests first and confirm they fail.

**Organization**: Tasks are grouped by user story so each story can be implemented and verified
independently.

**Implementation prerequisite**: Feature 001 (`specs/001-family-expense-management`) must be
implemented first; this feature localizes and ships that application.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- Single project: `src/`, `tests/`, `messages/`, `scripts/` at repository root
- Delivery assets: `.github/workflows/`, `Dockerfile`, `docker-compose.yml`, `docs/`

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Add the localization and delivery scaffolding without changing behavior

- [X] T001 Add `next-intl` to dependencies and set `output: "standalone"` in `next.config.ts`
- [X] T002 [P] Create `src/i18n/config.ts` exporting `locales = ['it','en'] as const`,
  `defaultLocale = 'en'`, and the `Language` union
- [X] T003 [P] Create `messages/en.json` and `messages/it.json` with the namespace skeleton from
  `contracts/i18n-catalog.md` (`common`, `nav`, `auth`, `family`, `members`, `expenses`, `recurring`,
  `mortgage`, `dashboard`, `settings`, `validation`, `errors`, `emails`)
- [X] T004 [P] Add `check:i18n` script to `package.json` and extend `.env.example` with
  `DATABASE_PATH`, `SESSION_SECRET`, `APP_URL`, `SMTP_*`, `PORT`, `HOSTNAME`
- [X] T005 [P] Create `.dockerignore` excluding `.env*`, `data/`, `specs/`, `tests/`, `docs/`, and
  build output

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core localization plumbing every story uses

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T006 Add forward-only migration adding `users.language TEXT NULL CHECK (language IN
  ('it','en'))` in `src/server/db/migrations/` and update `src/server/db/schema.ts`
- [X] T007 [P] Implement locale resolution in `src/i18n/request.ts` with precedence account →
  `NEXT_LOCALE` cookie → primary `Accept-Language` (`it-*` → `it`, otherwise `en`) → `en`
- [X] T008 [P] Create `src/i18n/types.ts` deriving the `Messages` type from `messages/en.json`
- [X] T009 [P] Implement formatting helpers in `src/lib/format.ts`: `formatMoney(minor, currency,
  locale)`, `formatDate(isoDate, locale)`, `formatPercent(basisPoints, locale)`,
  `parseMoney(input, currency)`; amounts stay in minor units and use the family currency
- [X] T010 [P] Implement `scripts/check-i18n.ts` enforcing CAT-1…CAT-5 (key parity both directions,
  non-empty values, valid ICU, matching arguments, no dead keys) with a non-zero exit code
- [X] T011 Wrap the root layout in `src/app/layout.tsx` with the i18n provider using the resolved
  locale and set `Content-Language` plus `Vary: Accept-Language, Cookie`
- [X] T012 [P] Create the error-code to catalog-key map in `src/i18n/errors.ts` covering the codes
  defined in the feature 001 HTTP contracts

**Checkpoint**: Localization infrastructure ready; user stories can proceed.

---

## Phase 3: User Story 1 - Switch the interface between Italian and English (Priority: P1) 🎯 MVP

**Goal**: Every screen renders in Italian or English, the choice applies immediately, persists per
account, and covers emails and formatting.

**Independent Test**: Switch languages on every screen, confirm immediate change without losing form
input, confirm persistence after sign-out/in and browser-based defaults, and confirm no untranslated
strings in either language.

### Tests for User Story 1

> Write these first and confirm they fail

- [X] T013 [P] [US1] Unit test catalog parity, ICU validity, argument parity, and dead keys in
  `tests/unit/i18n-parity.test.ts`
- [X] T014 [P] [US1] Unit test locale formatting (EUR it vs en, date ordering, basis-point
  percentages unchanged) in `tests/unit/i18n-format.test.ts`
- [X] T015 [P] [US1] Integration test locale precedence (account beats cookie, cookie beats
  `Accept-Language`, unsupported → English) in `tests/integration/i18n.test.ts`
- [X] T016 [P] [US1] Integration test `PATCH /api/me/language` (200, 401, 422 unsupported, session
  survives, idempotent) in `tests/integration/me-language.test.ts`

### Implementation for User Story 1

- [X] T017 [P] [US1] Create `src/components/layout/LanguageSwitcher.tsx` listing Italiano and
  English, updating state immediately, writing the `NEXT_LOCALE` cookie, and calling the API when
  signed in
- [X] T018 [US1] Implement `PATCH /api/me/language` in `src/app/api/me/language/route.ts`
  validating `it|en` and persisting `users.language`
- [X] T019 [US1] Implement `GET /api/me` in `src/app/api/me/route.ts` returning `language` and
  `languageSource` per `contracts/http-api.md`
- [X] T020 [P] [US1] Translate `common`, `nav`, and `auth` namespaces in `messages/en.json` and
  `messages/it.json`
- [X] T021 [P] [US1] Translate `family`, `members`, `settings`, `validation`, and `errors`
  namespaces in `messages/en.json` and `messages/it.json`
- [X] T022 [P] [US1] Translate `expenses` and `recurring` namespaces in `messages/en.json` and
  `messages/it.json`
- [X] T023 [P] [US1] Translate `mortgage` and `dashboard` namespaces in `messages/en.json` and
  `messages/it.json`, using ICU plural for member counts
- [X] T024 [US1] Replace hardcoded labels across `src/app/(public)/` and `src/app/(app)/` pages with
  typed `t()` calls, including empty, loading, error, and confirmation states
- [X] T025 [US1] Map API error codes to localized messages in forms and toasts via
  `src/i18n/errors.ts`; remove server error prose from user-facing output
- [X] T026 [US1] Switch all money, date, and percentage rendering to `src/lib/format.ts` so the
  family currency and locale conventions are consistent
- [X] T027 [US1] Localize invitation email subject/body in `emails.invitation.*` and render with the
  recipient's language, falling back to the inviter's language, in
  `src/server/services/invitations.ts`
- [X] T028 [US1] Implement runtime missing-key fallback to English with a logged warning (never a raw
  key) in `src/i18n/request.ts`
- [X] T029 [US1] Add the language control and read-only preference display to
  `src/app/(app)/settings/page.tsx`, persisting only when signed in
- [X] T030 [US1] Sweep both catalogs with `pnpm check:i18n` and the quickstart localization scenarios;
  remove dead keys introduced during translation

**Checkpoint**: US1 is fully functional and independently verifiable; MVP is shippable.

---

## Phase 4: User Story 2 - Automatic container image publication (Priority: P2)

**Goal**: A gated pipeline builds and publishes a multi-architecture image to GHCR with immutable
and versioned tags.

**Independent Test**: Merge to `main` and pull the commit and moving tags; push a semver tag and pull
the versioned tags; break a test and confirm nothing is published; build a fork PR and confirm no
push.

### Tests for User Story 2

- [X] T031 [P] [US2] Add workflow lint job entry for `actionlint` in `.github/workflows/ci.yml` and a
  script `lint:workflows` in `package.json`
- [X] T032 [P] [US2] Add an integration test asserting `next.config.ts` sets standalone output and
  the Dockerfile runtime stage is non-root in `tests/integration/container-config.test.ts`

### Implementation for User Story 2

- [X] T033 [P] [US2] Create multi-stage `Dockerfile` (install, build, minimal runtime on
  `node:22-alpine`, uid 1001, `/data`, `PORT=3000`, `HOSTNAME=0.0.0.0`)
- [X] T034 [P] [US2] Create `docker/entrypoint.sh` running idempotent migrations then `exec` the
  standalone server, used by the `Dockerfile`
- [X] T035 [US2] Create `.github/workflows/ci.yml` with `push` and `pull_request` triggers,
  `contents: read`, and steps: install, lint, typecheck, `check:i18n`, tests, build, `actionlint`,
  `docker compose config -q`
- [X] T036 [US2] Create `.github/workflows/publish-image.yml` with `quality` (reusing the `ci.yml`
  workflow) and an `image` job that depends on it
- [X] T037 [US2] Configure buildx platforms `linux/amd64,linux/arm64`, `provenance: true`,
  `sbom: true`, and GHA build cache in `.github/workflows/publish-image.yml`
- [X] T038 [US2] Implement the tag matrix in `.github/workflows/publish-image.yml`:
  `sha-<short7>` always; `latest` on `main`; `{{version}}` and `{{major}}.{{minor}}` on `v*`
- [X] T039 [US2] Add publish guards in `.github/workflows/publish-image.yml`: not a PR, repository
  equality, and semver regex for tags; PR runs build with `push: false`
- [X] T040 [US2] Add secret scan and digest/tag reporting to the run summary in
  `.github/workflows/publish-image.yml`
- [X] T041 [US2] Verify the image starts standalone locally with `docker run` using a temp `/data`
  volume and reaches `/api/health`; record the command in `docs/deployment.md`
- [ ] T042 [US2] Confirm failure gating with a throwaway failing run of
  `.github/workflows/publish-image.yml` and document the observed result in the pull request

**Checkpoint**: US2 is verifiable end-to-end from the registry.

---

## Phase 5: User Story 3 - Documented Docker Compose self-hosting (Priority: P3)

**Goal**: An operator reaches a healthy self-hosted installation from the published image using the
documented Compose setup.

**Independent Test**: On a clean machine, follow the guide to a healthy app in under 10 minutes, then
verify restart, upgrade, and backup/restore keep the data.

### Tests for User Story 3

- [X] T043 [P] [US3] Integration test `GET /api/health` returns 200 `{status:"ok",checks:{database:
  "ok"}}` with `Cache-Control: no-store` and 503 when the database read fails in
  `tests/integration/health.test.ts`
- [X] T044 [P] [US3] Test asserting every environment variable documented in `docs/deployment.md`
  exists in `docker-compose.yml` with matching required/optional status in
  `tests/integration/docs-env.test.ts`

### Implementation for User Story 3

- [X] T045 [P] [US3] Implement `GET /api/health` in `src/app/api/health/route.ts` with a real
  `SELECT 1`, no sensitive details, and 2-second timeout
- [X] T046 [P] [US3] Create `docker-compose.yml` with the published image reference,
  `restart: unless-stopped`, port `3000:3000`, `./data:/data` volume, environment interpolation, and
  the `/api/health` healthcheck with `start_period: 20s`
- [X] T047 [US3] Write `docs/deployment.md`: quickstart, required/optional environment variables,
  version pinning, supported architectures, TLS/reverse-proxy note
- [X] T048 [US3] Add upgrade, backup (`docker compose exec app node scripts/backup-db.mjs`), and
  restore procedures to `docs/deployment.md`
- [X] T049 [US3] Ship `scripts/backup-db.js` using the SQLite online backup API and write to
  `/data/backups` with timestamped filenames; ensure it is copied into the runtime image
- [ ] T050 [US3] Validate `docs/deployment.md` on a clean Docker host: fresh install, health within
  60 seconds, `down`/`up` persistence, image upgrade, and backup/restore; record results in
  `specs/002-container-release-i18n/quickstart.md`

**Checkpoint**: All three stories are independently functional.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Consistency, documentation, and hardening across stories

- [X] T051 [P] Update `README.md` with the published image reference, Compose link, and language
  support
- [ ] T052 [P] Add an accessibility check for the language switcher (keyboard reachable, announced
  change) in `tests/unit/language-switcher.test.ts`
- [X] T053 [P] Review `messages/en.json` and `messages/it.json` for tone and terminology
  consistency (informal Italian, neutral gender) and remove any duplicated `common` keys
- [ ] T054 [P] Verify no secrets or environment files are present in the `Dockerfile` build context
  (per `.dockerignore`) or repository, and document the check in the pull request
- [ ] T055 Run the full `quickstart.md` validation for all three stories and fix any drift
- [X] T056 Final gate via `package.json` scripts: `pnpm lint && pnpm typecheck && pnpm check:i18n &&
  pnpm test && pnpm build` must pass before merge

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies
- **Foundational (Phase 2)**: Depends on Setup; blocks all stories
- **US1 (Phase 3)**: Depends on Foundational
- **US2 (Phase 4)**: Depends on Foundational; does not depend on US1 content, but the image includes
  it, so run after US1 for a meaningful image
- **US3 (Phase 5)**: Depends on US2 for a published image and on US1 only for a complete app; health
  endpoint work can start in parallel with US2
- **Polish (Phase 6)**: Depends on all chosen stories

### Within Each User Story

- Tests first, then implementation
- Catalogs before wiring labels
- Formatting helpers before replacing display code
- Workflow quality job before the publish job
- Dockerfile before Compose
- Compose before the deployment guide validation

### Parallel Opportunities

- T002–T005 (setup), T007–T012 (foundational) run in parallel
- T013–T016 (US1 tests) run in parallel
- T020–T023 translate four disjoint namespace groups in parallel
- T033–T034 (Dockerfile and entrypoint) run in parallel; T035 and T036 can follow
- T043–T046 (health and Compose) run in parallel once US2 tags are known
- T051–T054 polish items run in parallel

---

## Parallel Example: User Story 1

```bash
Task: "Unit test catalog parity in tests/unit/i18n-parity.test.ts"
Task: "Unit test locale formatting in tests/unit/i18n-format.test.ts"
Task: "Integration test locale precedence in tests/integration/i18n.test.ts"
Task: "Integration test PATCH /api/me/language in tests/integration/me-language.test.ts"

Task: "Translate common/nav/auth namespaces in messages/en.json and messages/it.json"
Task: "Translate family/members/settings/validation/errors namespaces in both catalogs"
Task: "Translate expenses/recurring namespaces in both catalogs"
Task: "Translate mortgage/dashboard namespaces in both catalogs"
```

## Parallel Example: User Story 2

```bash
Task: "Create multi-stage Dockerfile with non-root runtime and /data volume"
Task: "Create docker/entrypoint.sh running migrations then the server"
Task: "Add actionlint workflow linting in .github/workflows/ci.yml"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 and Phase 2
2. Complete Phase 3 (US1)
3. **STOP and VALIDATE**: run the localization scenarios in `quickstart.md`
4. Ship the localized app; the pipeline and Compose can follow

### Incremental Delivery

1. US1 → validated bilingual app
2. US2 → gated multi-arch image in GHCR
3. US3 → documented Compose installation
4. Polish → README, accessibility, final gates

### Notes

- Commit after each task or logical group.
- The pipeline must never publish when `quality` fails; verify with a deliberate failing run.
- Keep money formatting in `src/lib/format.ts`; never format currencies in components.
