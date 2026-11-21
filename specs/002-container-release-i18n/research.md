# Research: Container Release and Italian/English Localization

**Date**: 2026-11-21 | **Plan**: [plan.md](./plan.md) | **Spec**: [spec.md](./spec.md)

All Technical Context unknowns are resolved below. No `NEEDS CLARIFICATION` remains.

## R1. Localization library and message format

- **Decision**: `next-intl` 4 in "without i18n routing" mode, ICU message syntax, catalogs as JSON
  under `messages/`.
- **Rationale**: It renders in React Server Components and client components with one API, supports
  ICU plural/select (needed for Italian), and does not require URL restructuring, which the spec
  excludes.
- **Alternatives considered**: `react-i18next` (client-centric; server components need extra
  plumbing); a hand-rolled dictionary (no pluralization or interpolation safety); locale-prefixed
  routes with `next-intl` routing (changes every URL, contradicts the spec).

## R2. Locale resolution order

- **Decision**: Resolve in this order: (1) signed-in member's stored `users.language`, (2)
  `NEXT_LOCALE` cookie, (3) primary `Accept-Language` tag, (4) `en`.
- **Rationale**: FR-003 and FR-004 both must hold. Account beats cookie so a shared browser does not
  leak another member's preference; `it-CH`, `it-IT` map to `it`; anything else falls back to
  `en`.
- **Alternatives considered**: Cookie only (loses preference across devices); `Accept-Language`
  only (ignores explicit choice).

## R3. No locale in URLs

- **Decision**: Keep routes as defined in feature 001; locale lives in the cookie/account only.
- **Rationale**: Explicitly assumed in the spec; avoids breaking deep links and invitation URLs.
- **Alternatives considered**: `/{locale}/...` routes (breaking change, more redirect logic).

## R4. Catalog layout and typing

- **Decision**: `messages/en.json` is the source of truth. Namespaces: `common`, `nav`, `auth`,
  `family`, `members`, `expenses`, `recurring`, `mortgage`, `dashboard`, `settings`, `validation`,
  `errors`, `emails`. `messages/it.json` mirrors the key set exactly. A `Messages` type derived
  from `en.json` makes `t()` calls type-checked.
- **Rationale**: Nested namespaces keep keys discoverable; typing prevents typos at compile time;
  one source of truth makes parity checks trivial.
- **Alternatives considered**: Flat keys (collisions, poor navigation); one file per screen
  (more files for translators to track).

## R5. Translation completeness checks

- **Decision**: `scripts/check-i18n.ts` runs in CI and fails on: missing keys in either locale,
  extra keys, mismatched ICU arguments between locales, invalid ICU syntax, empty values, and keys
  that no source file references. Unused-key detection scans string literals passed to `t(`.
- **Rationale**: FR-008 requires the build to fail on drift; runtime fallback alone would hide
  gaps until a user sees them.
- **Alternatives considered**: A hosted translation platform (third-party data flow, Principle II);
  runtime-only fallback (silent gaps).

## R6. Locale-aware formatting of money

- **Decision**: Amounts are converted from minor units once, then formatted with `Intl.NumberFormat`
  using the resolved locale and the **family's** currency code (explicit currency, never the
  locale's default). Dates use the locale's day/month order; timestamps stay UTC in transport.
- **Rationale**: FR-005 and Principle III: switching language must never change the amount or the
  currency. Italian uses a comma decimal separator; the underlying integer is unchanged.
- **Alternatives considered**: Locale-derived currency (would show USD for `en`); storing formatted
  strings (violates exact arithmetic).

## R7. Pluralization and gender

- **Decision**: All countable strings use ICU `plural` with Italian `one`/`other`; no gendered
  member labels; Italian copy uses the informal second person.
- **Rationale**: Italian plural rules differ from English and naive `"s"` suffixes are wrong;
  neutral wording avoids gender agreement problems.
- **Alternatives considered**: Concatenated suffixes (breaks Italian); gendered messages (locale
  variants explode).

## R8. Language switcher behavior and persistence

- **Decision**: A header control present on every authenticated and public screen lists Italiano and
  English. Selecting one updates client state immediately (no navigation), writes the `NEXT_LOCALE`
  cookie, and, when signed in, sends `PATCH /api/me/language`. Failure to persist is reported
  without blocking the visual switch.
- **Rationale**: FR-002 (immediate, no input loss) and FR-003 (persistence) with a graceful failure
  path.
- **Alternatives considered**: Full page reload on switch (loses form state); server-only switch
  (requires a round trip before any text changes).

## R9. Localized email

- **Decision**: Invitation emails are rendered from the `emails.invitation.*` catalog entries in the
  recipient's language when the recipient already has an account, otherwise the inviter's
  language. Subject and body are both localized; the link is language-independent.
- **Rationale**: FR-007; invitations are often the first contact with the product.
- **Alternatives considered**: Always English (fails the requirement); recipient-language detection
  by email domain (unreliable).

## R10. Health endpoint

- **Decision**: `GET /api/health` is unauthenticated and returns `200 {status:"ok",
  checks:{database:"ok"}}` after a successful `SELECT 1`; `503 {status:"degraded"}` otherwise. No
  version, host, or configuration details leak.
- **Rationale**: FR-023 and SC-011 need a deterministic readiness signal for Compose; keeping it
  anonymous makes health checks trivial without exposing data.
- **Alternatives considered**: TCP check only (does not prove the database opened); authenticated
  health (defeats container health checks).

## R11. Container image build

- **Decision**: Multi-stage Dockerfile: dependency install, Next.js build with `output:
  "standalone"`, minimal runtime stage on `node:22-alpine`, non-root user (uid 1001), `PORT=3000`,
  `HOSTNAME=0.0.0.0`, `/data` volume, entrypoint applies pending migrations then `exec`s the
  server. `.dockerignore` excludes `.env*`, `data/`, tests, and specs.
- **Rationale**: Standalone output keeps the image small; non-root and no secrets satisfy FR-017;
  running migrations before start makes restarts self-healing (FR-025).
- **Alternatives considered**: Full `node_modules` runtime image (large, dev tooling shipped);
  separate migration job (extra deployment artifact, Principle I).

## R12. Multi-architecture publication

- **Decision**: Buildx with QEMU for `linux/amd64` and `linux/arm64`, provenance and SBOM attached,
  GitHub Actions build cache. A failure on either platform fails the job; no partial manifest.
- **Rationale**: Self-hosters run both x86 servers and ARM boxes (Raspberry Pi, Apple Silicon);
  FR-016 requires all-or-nothing.
- **Alternatives considered**: amd64-only (excludes common self-hosting hardware); per-arch
  workflows (two manifests to merge, more failure modes).

## R13. Workflow triggers, permissions, and fork safety

- **Decision**: `publish-image.yml` triggers on `push` to the default branch, `push` of `v*` tags,
  and `pull_request`. Permissions: `contents: read`, `packages: write`. Publish steps are guarded by
  `github.event_name != 'pull_request'` and an explicit repository equality check so fork PRs never
  receive a push token. Concurrency groups cancel superseded PR runs.
- **Rationale**: FR-011, FR-014, FR-015, FR-017. Separate quality and publish jobs guarantee checks
  precede publication (FR-014).
- **Alternatives considered**: Single job doing everything (a failed test after push could leave a
  tag); `pull_request_target` (dangerous for forks).

## R14. Tag strategy

- **Decision**: `docker/metadata-action` produces: `sha-<short>` on every publish; `latest` on the
  default branch; `{{version}}` and `{{major}}.{{minor}}` on `v*` tags. PR builds are untagged and
  not pushed.
- **Rationale**: SC-007 requires versioned tags plus an immutable identifier; `latest` gives the
  moving branch tag required by US2.
- **Alternatives considered**: `latest` on every tag (breaks pinning); date tags (less meaningful).

## R15. Validation gates in CI

- **Decision**: `ci.yml` runs lint, typecheck, `check-i18n`, unit/integration tests, and a
  production build on every push and PR. `publish-image.yml` declares `needs: quality` equivalent
  by running the same script set in a prerequisite job before buildx.
- **Rationale**: FR-014 and SC-008; one definition of "quality" shared by both workflows via a
  reusable workflow.
- **Alternatives considered**: Duplicated steps (drift); publish first and validate later (violates
  the requirement).

## R16. Compose file validity and documentation drift

- **Decision**: CI runs `docker compose -f docker-compose.yml config -q` and `actionlint` on
  workflow files. The deployment doc references the same environment variable names as
  `docker-compose.yml`; a test asserts every variable documented in `docs/deployment.md` exists in
  the Compose file.
- **Rationale**: FR-028 and SC-009: guides rot silently otherwise.
- **Alternatives considered**: Manual review only (drift is inevitable).

## R17. Version tag guard

- **Decision**: Publication on tags runs only when the tag matches `v?[0-9]+\.[0-9]+\.[0-9]+`
  (optionally with a pre-release suffix); other tags are ignored, not published.
- **Rationale**: Spec edge case; prevents malformed tags from creating confusing versions.
- **Alternatives considered**: Publishing any tag (garbage tags, unpredictable ordering).

## R18. Startup migrations and volume

- **Decision**: Migrations are idempotent and run in the entrypoint before the server starts;
  `data/` holds `app.sqlite`, WAL files, and `backups/`. The image creates `/data` with ownership for
  uid 1001.
- **Rationale**: FR-025 and the single-container constraint; no external job.
- **Alternatives considered**: Migrating on first request (race conditions, slow responses).

## R19. Backup inside the container

- **Decision**: `node scripts/backup-db.js` (online backup API) is shipped in the image and invoked
  through `docker compose exec app node scripts/backup-db.js`; the deployment doc documents the
  file location and the stop-replace-start restore procedure.
- **Rationale**: FR-026 and Principle IV.
- **Alternatives considered**: Host-level `cp` (corrupt under WAL); volume snapshot (host-specific).

## R20. Dependency and secret hygiene

- **Decision**: No additional runtime dependency beyond `next-intl`; no translation service; all
  registry credentials come from `GITHUB_TOKEN`; `.dockerignore` excludes environment files and
  local data; a secret scan step checks the built image labels and repository for committed
  credentials.
- **Rationale**: Principle II and FR-017/FR-012 (SC-012).
- **Alternatives considered**: A personal access token in secrets (unnecessary); an external
  translation CDN (third-party data flow).
