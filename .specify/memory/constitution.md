<!--
Sync Impact Report
Version change: 1.0.0 -> 1.1.0
Rationale: MINOR. The pragmatic testing policy is replaced by a mandatory baseline: basic unit
tests are required for main functionality and must pass before merge. No principle is removed or
redefined; the quality gates are materially expanded.
Modified principles: none (Principle III text unchanged; its determinism rules now apply to a
mandatory test suite)
Modified sections:
  - Development Workflow and Quality Gates: "Testing policy (pragmatic)" replaced by
    "Testing policy (mandatory baseline)"; required gates now include the test suite
Added sections: none
Removed sections: none
Deferred TODOs: none
-->

# Personal Finance Constitution

## Core Principles

### I. Monolith-First Simplicity

Personal Finance is a single deployable web application. There MUST be exactly one runtime
artifact (one Next.js application) serving UI and API; splitting into microservices, separate
backend services, or independently deployed packages is prohibited unless a measured problem
cannot be solved inside the monolith. All code lives in one repository with one dependency graph,
and shared logic is imported directly rather than duplicated. Each new abstraction MUST be
justified by at least two concrete call sites; organizational boundaries alone are not a reason
to add a layer.

Rationale: A family finance tool has one household, modest traffic, and a single maintainer.
Distribution multiplies operational cost without buying anything; simple code at this scale is
the fastest and safest path.

### II. Household Data Isolation and Privacy

Every persisted record MUST belong to exactly one household, and every read or write path MUST be
scoped by household at the data-access layer rather than in the UI. Financial records, accounts,
and reports shared outside the household are prohibited. The application MUST be self-hostable and
MUST NOT send user financial data, page content, or telemetry to third parties; analytics, error
reporting, and fonts MUST be self-hosted or disabled by default. Secrets and configuration MUST
come from environment variables and MUST NOT be committed. Sessions MUST expire and MUST be
invalidated on logout.

Rationale: The data is the family's most sensitive information. Isolation and self-hosting are
correctness properties, not preferences: a leak is unrecoverable and cannot be "fixed later".

### III. Financial Correctness

Money MUST be stored and computed in minor units (integer cents) or an exact decimal type; binary
floating-point arithmetic on monetary values is prohibited. Every monetary amount MUST carry a
currency code, and conversions MUST be explicit and recorded. Rounding rules MUST be stated in code
and applied once, at presentation or posting boundaries, never silently mid-calculation. Imports
and reports MUST be reproducible: identical inputs produce identical outputs. Any automated test
that exists MUST be deterministic, independent of wall-clock time and network, and MUST use an
isolated database.

Rationale: Silent cents-level drift destroys trust faster than any bug. Exact arithmetic is cheap
to adopt at the start and expensive to retrofit after balances are wrong.

### IV. Data Ownership and Portability

All user data MUST remain extractable by the user at any time through documented export in an open
format (CSV at minimum, plus a complete database file). Schema changes MUST be implemented as
forward-only, versioned migrations that are committed to the repository; ad-hoc schema edits on a
live database are prohibited. Backups MUST be a supported operation (single-file SQLite copy plus
restore instructions) documented in the README. The application MUST be able to start from a fresh
database with migrations alone.

Rationale: Self-hosting only means something if the owner can leave with their data and recover
from failure. Migrations and backups are the difference between a hobby script and a durable tool.

### V. YAGNI and Incremental Delivery

Work MUST map to a documented user-visible scenario; speculative features, unused configuration
flags, and dead code MUST be removed rather than carried forward. Each increment MUST leave the
application runnable and the schema migratable. Prefer the smallest implementation that satisfies
the current scenario; when a simpler alternative exists, it MUST be chosen or the deviation
justified in the pull request. Breaking changes to stored data MUST include a migration path.

Rationale: Scope discipline is what keeps a personal monolith personal. Unused generality is
cost paid forever for a benefit that may never arrive.

## Technical Constraints

- **Stack**: TypeScript with Node.js, using Next.js as the full-stack framework. UI components are
  React; server logic runs in Next.js route handlers or server actions. One language across the
  stack.
- **Persistence**: SQLite as the single relational store, accessed through one data-access layer
  (ORM or typed query builder). No second database, cache server, or message broker without a
  documented amendment.
- **Schema management**: Migration files are the only way schema changes reach a database.
- **Runtime**: The application MUST run from a single container or process, configured by
  environment variables, with no external services required beyond the filesystem.
- **Dependencies**: Every new runtime dependency MUST be justified by a requirement it satisfies;
  unmaintained or telemetry-collecting packages are prohibited.
- **Accessibility and responsiveness**: Core flows (record a transaction, review balances) MUST be
  usable on a phone browser and reachable by keyboard.

## Development Workflow and Quality Gates

- **Repository flow**: Trunk-based development. Work happens on short-lived branches merged into
  `main` through pull requests with a descriptive summary.
- **Required gates**: Automated type checking, linting, and the unit test suite MUST pass before
  merge. The build MUST succeed. Manual smoke verification of the changed flow MUST be described in
  the pull request.
- **Testing policy (mandatory baseline)**: Basic unit tests MUST exist and MUST pass for every main
  functionality, defined as: money arithmetic and rounding, transaction entry and validation rules,
  balance and report aggregation, household scoping in the data-access layer, and import parsing.
  Each behavior change or bug fix in those areas MUST add or update tests in the same change; a
  merge that reduces coverage of main functionality is prohibited. Presentation-only code and thin
  framework glue are exempt from mandatory unit tests. All tests MUST be deterministic and isolated
  as defined in Principle III.
- **Schema changes**: Any migration MUST be reviewed for reversibility (restore-from-backup plan)
  and MUST ship with the code that depends on it in the same change.
- **Dependency changes**: Adding or upgrading a runtime dependency requires a note in the pull
  request stating why it is needed and what it replaces.
- **Security**: No secrets in code or logs. Any feature touching authentication or cross-household
  data access MUST be reviewed explicitly against Principle II.

## Governance

This constitution supersedes conflicting practices, habits, and tooling defaults. Where a
principle and a convenience conflict, the principle wins or the constitution is amended first.

**Amendment procedure**: Amendments are proposed as a pull request that modifies this file and
includes a Sync Impact Report describing the version change, affected principles, and any
migration plan. Approval requires the repository owner. Dependent templates and commands read this
file at runtime and MUST NOT be edited as part of an amendment.

**Versioning policy**: Semantic versioning applies to this document. MAJOR for backward-incompatible
governance changes (principle removal or redefinition), MINOR for a new principle or materially
expanded guidance, PATCH for clarifications and wording fixes. Every amendment updates the version
line and the Last Amended date.

**Compliance review**: Every pull request is checked against the principles above; reviewers MUST
call out violations explicitly rather than deferring them. Principle exceptions MUST be recorded in
the pull request with rationale and a follow-up task. A violation that ships becomes debt and MUST
be added to the next increment's scope.

**Version**: 1.1.0 | **Ratified**: 2026-11-21 | **Last Amended**: 2026-11-21
