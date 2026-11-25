# Implementation Plan: Container Release and Italian/English Localization

**Branch**: `002-container-release-i18n` | **Date**: 2026-11-21 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/002-container-release-i18n/spec.md`

## Summary

Localize the existing monolith in Italian and English with a per-account language preference and
cookie-based locale resolution, then make the application shippable: a multi-stage container image
built and published to GitHub Container Registry by a gated workflow, and a documented Docker
Compose setup that takes an operator from zero to a healthy self-hosted installation. Translation
completeness is enforced in CI so the two catalogs cannot drift.

## Technical Context

**Language/Version**: TypeScript 5.9 (strict), Node.js 22 LTS

**Primary Dependencies**: Next.js 15 (App Router, React 19), next-intl 4 (ICU messages),
Drizzle ORM, better-sqlite3, Zod, Docker Buildx/BuildKit, GitHub Actions

**Storage**: Existing SQLite database; `users.language` column added by migration; anonymous
visitors keep locale in a first-party cookie

**Testing**: Vitest unit tests for catalog parity, placeholder consistency, and locale formatting;
integration tests for locale resolution and the language preference endpoint; `actionlint` for
workflows; `docker compose config` validation

**Target Platform**: Linux container (amd64 and arm64), modern browsers

**Project Type**: Single-project web application (monolith) plus delivery pipeline

**Performance Goals**: Language switch visible in under 1 second; image published within 15
minutes of a default-branch merge; container healthy within 60 seconds of start

**Constraints**: Two languages only (it, en); no locale prefix in URLs; private GHCR package
(pull requires a `read:packages` token); no registry credentials beyond the workflow token; single
container with a `/data` volume

**Scale/Scope**: 3 CI workflows, 2 message catalogs, 1 Dockerfile, 1 Compose file, 1 deployment
guide, ~9 screens already defined in feature 001

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Status |
|---|---|---|
| I. Monolith-First Simplicity | Pipeline and Compose add no runtime service; one container | PASS — build/publish artifacts only; no translation platform or sidecar |
| II. Household Data Isolation and Privacy | Locale handling must not move data off-host; no third-party i18n service | PASS — catalogs are repository files; email stays on configured SMTP |
| III. Financial Correctness | Localized formatting must not change amounts or currency | PASS — formatting wraps minor units; currency comes from the family |
| IV. Data Ownership and Portability | Volume persists data; migrations run at startup; backup/restore documented | PASS — Compose volume + documented backup; database export unchanged |
| V. YAGNI and Incremental Delivery | Only it/en, no locale URLs, no translation management UI | PASS — scope explicitly bounded |
| Testing baseline (Workflow) | Tests cover main functionality | PASS — catalog parity and locale formatting are unit-tested; pipeline gates on the suite |

No violations. Complexity Tracking is intentionally empty.

## Project Structure

### Documentation (this feature)

```text
specs/002-container-release-i18n/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/
│   ├── http-api.md      # Phase 1 output
│   ├── ci-pipeline.md   # Phase 1 output
│   ├── compose.md       # Phase 1 output
│   └── i18n-catalog.md  # Phase 1 output
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 output (/speckit-tasks)
```

### Source Code (repository root)

Additions to the layout created by feature 001:

```text
.github/
└── workflows/
    ├── ci.yml                          # lint, typecheck, i18n check, tests, build
    └── publish-image.yml               # buildx multi-arch, push to ghcr.io

messages/
├── en.json                             # source catalog (typed keys)
└── it.json                             # Italian catalog (same key set)

scripts/
├── check-i18n.ts                       # parity, placeholder, unused-key checks
└── backup-db.ts                        # existing feature 001 helper

src/
├── i18n/
│   ├── config.ts                       # supported locales, default locale
│   ├── request.ts                      # locale resolution (account > cookie > Accept-Language)
│   └── types.ts                        # typed message keys
├── app/
│   ├── api/
│   │   ├── health/route.ts             # unauthenticated liveness/readiness
│   │   └── me/language/route.ts        # PATCH language preference
│   └── (app)/layout.tsx                # renders LanguageSwitcher
└── components/
    └── layout/
        └── LanguageSwitcher.tsx

Dockerfile                              # multi-stage, standalone output, non-root
.dockerignore
docker-compose.yml
docs/
└── deployment.md                       # Compose quickstart, upgrade, backup, restore

tests/
├── unit/
│   ├── i18n-parity.test.ts
│   └── i18n-format.test.ts
└── integration/
    ├── i18n.test.ts
    └── health.test.ts
```

**Structure Decision**: The localization layer lives in `src/i18n` with catalogs at the repository
root so translators can edit JSON without touching code. Locale is cookie-based with no URL
prefix, matching the spec. Delivery assets (workflows, Dockerfile, Compose, deployment doc) stay at
the repository root as the single deployable artifact requires, per Principle I.

## Complexity Tracking

No constitution violations or justified deviations.
