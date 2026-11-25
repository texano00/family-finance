# CI Pipeline Contract

**Date**: 2026-11-21 | **Plan**: [plan.md](../plan.md) | **Spec**: [spec.md](../spec.md)

Two workflows: `ci.yml` (validation) and `publish-image.yml` (publication). Publication is
impossible without passing the same validation.

## `ci.yml` — validation

| Item | Value |
|---|---|
| Triggers | `push` (any branch **except `main`**), `pull_request` |
| Permissions | `contents: read` |
| Concurrency | group by `workflow + ref`, cancel superseded PR runs |
| Jobs | `quality` |
| Steps | install → lint → typecheck → `check-i18n` → unit tests → integration tests → production build → `actionlint` → `docker compose config -q` |

Failure of any step fails the job and blocks merge. No artifacts are published.

Pushes to `main` are intentionally excluded: they are validated once by the `quality` job of
`publish-image.yml`. Running both workflows on `main` duplicated the entire suite (install, lint,
typecheck, i18n, tests, build) and doubled the runner minutes without adding a gate.

## `publish-image.yml` — build and publish

| Item | Value |
|---|---|
| Triggers | `push` to `main`; `push` of tags `v*`; `pull_request`; `workflow_dispatch` |
| Permissions | `contents: read`, `packages: write` (only granted on publish runs) |
| Concurrency | group by `workflow + ref`; cancel in progress for PRs only |
| Jobs | `quality` (same steps as `ci.yml`, skipped on pull requests) → `image` (`needs: quality`) |

On pull requests the `quality` job is skipped because `ci.yml` already ran the same suite; the
`image` job still runs with `push: false` so PRs prove buildability. The `image` job is conditioned
with `always() && (quality succeeded || (quality skipped && pull_request))`, so a failed quality job
on `main` or on a tag can never publish.

### Publish guard

The push step runs only when **all** are true:

1. `github.event_name != 'pull_request'`
2. `github.repository == 'texano00/family-finance'` (fork and mirror safety)
3. For tag runs, the ref matches `refs/tags/v<semver>` with
   `^v?[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$`

Otherwise the job still builds the image (`push: false`) so PRs prove buildability.

### Image identity

| Trigger | Tags produced |
|---|---|
| Push to `main` | `sha-<7-char-sha>`, `latest` |
| Tag `v1.4.0` | `sha-<7-char-sha>`, `1.4.0`, `1.4` |
| Pull request | none (not pushed) |

- Registry: `ghcr.io/<owner>/<repo>` in lowercase.
- Platforms: `linux/amd64`, `linux/arm64` (buildx + QEMU). Any platform failure fails the job.
- `provenance: true`, `sbom: true`, build cache `type=gha`.
- Re-running the same ref overwrites identical tags only after a successful build.

### Reporting

The run summary records: commit, ref, generated tags, digest, platforms, and whether the image was
pushed. Digest and tags are also emitted as job outputs for downstream use.

### Secrets

- Only `GITHUB_TOKEN` is used for registry login.
- No repository-stored registry password, no personal access token.
- `.dockerignore` excludes `.env*`, `data/`, `specs/`, `tests/`, `docs/`.
- A secret scan step fails the job if a high-confidence credential pattern is found in the build
  context or image labels.

## Package visibility

The published GHCR package is **private**, because the image contains the compiled application from
a private repository. Pulling therefore requires `docker login ghcr.io` with a token that has
`read:packages`; the deployment guide documents that step before `docker compose pull`. Making the
package public is possible from the package settings but is not part of the supported setup.

## Failure semantics

| Situation | Result |
|---|---|
| Lint/typecheck/test/i18n failure | No image built or pushed |
| amd64 build fails | Job fails; nothing pushed |
| arm64 build fails | Job fails; nothing pushed (no amd64-only manifest) |
| Registry outage | Job fails visibly; re-run is safe |
| Invalid version tag | Publication step skipped; run still validates |
| Fork PR | Build only; never pushes |

## Required repository configuration

| Setting | Value |
|---|---|
| Actions | Enabled for the repository |
| Default branch | `main` |
| Package visibility | Public (after first publish) |
| Branch protection | Require `quality` checks before merge |
