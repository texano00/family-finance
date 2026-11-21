# Feature Specification: Container Release and Italian/English Localization

**Feature Branch**: `002-container-release-i18n`

**Created**: 2026-11-21

**Status**: Draft

**Input**: User description: "Create the GitHub Action to build and push the container image on
ghcr and document the Docker Compose setup. Make the web solution multi-language, Italian and
English."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Switch the interface between Italian and English (Priority: P1)

A family member uses the application in Italian or English. The choice is available from every
screen, takes effect immediately, is remembered for their account, and covers every message they
can see, including validation errors, empty states, and invitation emails.

**Why this priority**: The product is used by an Italian household; an interface in the wrong
language blocks or confuses daily use and is the most direct user-visible value of this feature.

**Independent Test**: With the app running, switch the language on each main screen, verify the
visible text changes immediately, the form input survives the switch, the choice persists after
sign-out and sign-in, and no screen shows an untranslated label.

**Acceptance Scenarios**:

1. **Given** a signed-in member with English selected, **When** they choose Italian from the
   language control, **Then** the current screen switches to Italian within one second without a
   reload and without losing entered form values.
2. **Given** a member who selected Italian, **When** they sign out and sign in again, **Then** the
   interface is still Italian.
3. **Given** an anonymous visitor whose browser prefers Italian, **When** they open the
   application, **Then** the interface is Italian; **When** the browser prefers an unsupported
   language, **Then** the interface is English.
4. **Given** any screen in either language, **When** a member walks through it, **Then** dates,
   numbers, and amounts follow that language's conventions while the amount stays in the family's
   currency.
5. **Given** an admin in Italian invites a new person, **When** the invitation email is sent,
   **Then** the email is in Italian.

---

### User Story 2 - Automatic container image publication (Priority: P2)

Every accepted change produces a runnable container image that is published automatically to the
GitHub Container Registry, identified by an immutable commit tag, and versioned when a release tag
is pushed. Quality checks run first, so a broken build never becomes a publishable image.

**Why this priority**: Operators need a trustworthy image available without building on their own
machine; this unblocks self-hosting and every future deployment.

**Independent Test**: Merge a change to the default branch and confirm a new image appears in the
registry with the commit tag and the moving branch tag; push a version tag and confirm the
versioned tags appear; open a pull request from a fork and confirm the image is built but not
pushed.

**Acceptance Scenarios**:

1. **Given** a merge to the default branch, **When** the pipeline finishes, **Then** an image is
   pullable from the registry tagged with the commit and with the branch's moving tag.
2. **Given** a version tag `v1.2.3`, **When** the pipeline finishes, **Then** additional tags
   `1.2.3` and `1.2` are pullable and point to the same image.
3. **Given** a change that fails type checks, linting, or tests, **When** the pipeline runs,
   **Then** no image is published.
4. **Given** a pull request that does not come from the repository itself, **When** its checks run,
   **Then** the image is built for validation but never pushed to the registry.
5. **Given** a published image, **When** it is inspected, **Then** it contains no credentials and
   runs on both supported processor architectures.

---

### User Story 3 - Documented Docker Compose self-hosting (Priority: P3)

An operator follows the documented Docker Compose setup from zero to a running, reachable
application using only the published image. The guide covers configuration, persistence, optional
email delivery, health, upgrades, and backup/restore.

**Why this priority**: The project is meant to be self-hosted by the family; without a tested
guide, the published image cannot be turned into a working installation.

**Independent Test**: On a clean machine with only Docker available, follow the documented steps
and confirm the app answers on its URL, survives a restart, and keeps data after recreating the
container.

**Acceptance Scenarios**:

1. **Given** a clean machine with Docker and the published image, **When** the operator follows
   the guide, **Then** the application is reachable and healthy within 10 minutes.
2. **Given** a running installation with data, **When** the container is recreated with the same
   configuration, **Then** all data is still present and the app is healthy.
3. **Given** an installation with email unconfigured, **When** an admin invites a member, **Then**
   the guide's copy-link fallback works and the invitation can be delivered manually.
4. **Given** the documented backup steps, **When** the operator follows them, **Then** a
   timestamped copy is produced and the restore steps bring the data back.

---

### Edge Cases

- Browser preference `it-CH` or `it-IT` selects Italian; any unsupported language selects English.
- Switching language with a half-filled form preserves every entered value.
- A translation key missing in one language falls back to English and is reported; a raw key is
  never displayed.
- Italian pluralization differs from English ("1 membro" / "2 membri"), and dates use
  day/month/year while amounts may use the comma decimal separator.
- The currency shown is always the family's currency; the language only changes formatting
  conventions, never the currency itself.
- An invitation email is sent before the recipient has an account, so the inviter's language is
  used.
- A version tag that is not a valid version is not published.
- Re-running a failed publication for the same commit is safe and does not produce conflicting
  tags.
- A multi-architecture build failing on one architecture fails the whole publication instead of
  silently publishing a partial image.
- Registry unavailability fails the run visibly; nothing is half-published.
- A fresh installation and an installation upgrading an existing data volume both become healthy
  within the documented health window.
- The Compose file runs with the published image reference and no local build step.

## Requirements *(mandatory)*

### Functional Requirements

**Localization**

- **FR-001**: The interface MUST be available in Italian and English, and every user-visible
  string MUST have a translation in both languages.
- **FR-002**: Every screen MUST expose a language control; changing the language MUST apply
  immediately, without reload and without losing unsaved input.
- **FR-003**: A signed-in member's language choice MUST persist for their account across sessions;
  an anonymous visitor's choice MUST persist for subsequent visits.
- **FR-004**: New visitors MUST see the language matching their browser preference when it is
  Italian or English, and English otherwise.
- **FR-005**: Dates, times, numbers, and monetary amounts MUST be formatted according to the
  selected language's conventions while remaining denominated in the family's currency and exact
  to its minor unit.
- **FR-006**: Validation messages, confirmations, empty states, errors, and navigation labels MUST
  be translated; no untranslated or raw-key text may be shown when a translation exists.
- **FR-007**: Invitation emails MUST be sent in a supported language; when the recipient's
  language is unknown, the inviter's language MUST be used.
- **FR-008**: The build MUST fail when a translation key is missing from either language or when an
  unused key remains, so the two catalogs stay complete and consistent.
- **FR-009**: At runtime, a missing translation MUST fall back to English and be reported, and MUST
  NOT break the screen.
- **FR-010**: Supporting an additional language later MUST require adding a translation resource
  only, with no change to feature screens.

**Container publication**

- **FR-011**: Every merge to the default branch MUST produce a container image published to the
  GitHub Container Registry.
- **FR-012**: Every published image MUST carry an immutable tag derived from the commit.
- **FR-013**: A version tag MUST additionally publish the versioned tags and point them to the
  same image as the commit tag.
- **FR-014**: Type checking, linting, and the test suite MUST pass before any image is published.
- **FR-015**: Pull requests MUST build the image for validation but MUST NOT publish it.
- **FR-016**: Published images MUST support both amd64 and arm64; a failure on either
  architecture MUST fail the publication.
- **FR-017**: The image MUST contain no credentials or secrets, and registry authentication MUST
  use credentials provided by the pipeline itself, never stored in the repository.
- **FR-018**: The published image MUST be pullable without authentication.
- **FR-019**: The pipeline MUST report the published tags and image digest for every successful
  publication.
- **FR-020**: Re-running a publication for the same commit MUST be idempotent and MUST NOT create
  conflicting tags.

**Deployment documentation**

- **FR-021**: The repository MUST provide a Docker Compose configuration that runs the published
  image with a persistent data volume and the required configuration values.
- **FR-022**: The documentation MUST lead an operator from a clean machine to a reachable, healthy
  application using only the published image.
- **FR-023**: The Compose setup MUST define a restart policy and a health check, and the
  application MUST become healthy within 60 seconds of starting.
- **FR-024**: Configuration MUST be supplied through documented environment variables, including
  the optional email settings and the documented copy-link fallback when email is not configured.
- **FR-025**: Data MUST survive container recreation and image upgrades; schema updates MUST be
  applied automatically at startup.
- **FR-026**: The documentation MUST include upgrade, backup, and restore procedures for the data
  volume.
- **FR-027**: The documentation MUST state the supported architectures and how to pin a specific
  version instead of the moving tag.
- **FR-028**: The Compose file and its documented commands MUST be validated automatically so the
  guide cannot drift from the real setup.

### Key Entities

- **Translation catalog**: The set of user-visible message keys and their Italian and English
  values; the single source for every displayed string.
- **Language preference**: The selected language for a member (stored with the account) or for an
  anonymous visitor (stored for subsequent visits).
- **Release**: A published image identified by commit, version tags, digest, and supported
  architectures.
- **Deployment configuration**: The Compose definition, required and optional environment values,
  the persistent data volume, and operator procedures.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of user-visible strings have both Italian and English translations, verified
  automatically on every change.
- **SC-002**: A member switches language in at most two interactions, and the switch is visible
  within one second without a reload.
- **SC-003**: The language choice persists across sign-out and sign-in in 100% of cases.
- **SC-004**: A scripted walkthrough of every screen in both languages shows zero untranslated
  strings.
- **SC-005**: Invitation emails arrive in the expected language in 100% of tested cases.
- **SC-006**: A merge to the default branch yields a pullable image within 15 minutes.
- **SC-007**: A version tag yields the versioned tags and the commit tag pointing to one image,
  verified by pulling each tag.
- **SC-008**: A deliberately failing change produces no published image in 100% of attempts.
- **SC-009**: A new operator completes the documented quickstart in under 10 minutes.
- **SC-010**: Data survives container recreation and an image upgrade in 100% of tested cases.
- **SC-011**: The container passes its health check within 60 seconds on both supported
  architectures.
- **SC-012**: A secret scan of the published image and repository finds zero credentials.

## Assumptions

- Italian and English are the only supported languages in v1; the structure allows adding more.
- Italian uses an informal tone, consistent with a family tool.
- The language is not part of the URL; signed-in members store it with the account and anonymous
  visitors store it in a first-party cookie.
- New visitors are matched on the primary browser language, with English as the fallback.
- The registry is the GitHub Container Registry under the repository owner, and the package is
  public.
- Publication triggers are the default branch and version tags; pull requests build only.
- Images are multi-architecture for amd64 and arm64.
- The Compose setup is a single application service with a persistent volume; external databases
  are not supported because the application stores its data in a single file.
- Email delivery is optional; the copy-link fallback remains available.
- Documentation lives in the repository README plus a dedicated deployment document.
- All pipeline credentials come from the platform's built-in token and repository secrets; none are
  committed.
