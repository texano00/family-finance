# Deployment with Docker Compose

This guide takes you from a clean machine to a running, self-hosted installation using the
published image. You need Docker with Compose v2.

The image is published to the GitHub Container Registry as
`ghcr.io/texano00/family-finance` and supports `linux/amd64` and `linux/arm64`. Tags:

| Tag | Meaning |
|---|---|
| `latest` | newest build of the default branch |
| `sha-<short>` | immutable build for one commit |
| `X.Y.Z`, `X.Y` | release tags |

Pin a version in production instead of `latest`.

### Package visibility

The package stays **private**: the image is built from a private repository, so publishing the
compiled application to anonymous users is not part of the supported setup. Authenticate once on
the host before pulling:

```bash
# GHCR_TOKEN is a classic PAT (or fine-grained token) with read:packages
echo "$GHCR_TOKEN" | docker login ghcr.io -u <github-user> --password-stdin
```

Docker stores the credential in `~/.docker/config.json`; `docker compose pull` then works for that
user. Making the package public is possible from the package settings, but it exposes the
compiled application to anyone and is not recommended.

## Quickstart

```bash
mkdir personal-finance && cd personal-finance

curl -fsSLo docker-compose.yml \
  https://raw.githubusercontent.com/texano00/family-finance/main/docker-compose.yml

cat > .env <<'EOF'
SESSION_SECRET=replace-with-at-least-32-random-characters
APP_URL=http://localhost:3000
EOF

# The image is private: authenticate once (token with read:packages)
echo "$GHCR_TOKEN" | docker login ghcr.io -u <github-user> --password-stdin

docker compose pull
docker compose up -d --force-recreate
docker compose ps          # wait for "healthy"
```

`docker compose ps` reports `healthy` once `/api/health` returns `200`, usually within a minute.
Open `APP_URL`, sign up, and create your family. Invite the other members from **Members**.

Without SMTP the invitation email is not sent; the member list shows a copyable invitation link.

The compose file pins `:latest`. For production, edit the `image:` line to the `sha-<short>` or
`X.Y.Z` tag you want to run, then `docker compose pull && docker compose up -d --force-recreate`.
`--force-recreate` is what guarantees a container restart on a new digest; a failed or skipped
pull leaves the old container running unchanged.

## Environment variables

| Variable | Required | Default | Notes |
|---|---|---|---|
| `DATABASE_PATH` | yes | `/data/app.sqlite` | must be on the `/data` volume |
| `SESSION_SECRET` | yes | — | at least 32 random characters |
| `APP_URL` | yes | `http://localhost:3000` | used in invitation links |
| `SMTP_HOST` | no | — | enables invitation email |
| `SMTP_PORT` | no | `587` | |
| `SMTP_USER` | no | — | |
| `SMTP_PASSWORD` | no | — | |
| `SMTP_FROM` | no | — | sender address |

TLS termination is not built in. Put the app behind your reverse proxy of choice and point
`APP_URL` at the public address. Cookies are marked `Secure` only when `APP_URL` starts with
`https://`, so a plain-HTTP localhost installation works out of the box.

## Upgrade

```bash
docker login ghcr.io -u <github-user>   # if the session expired
docker compose pull
docker compose up -d --force-recreate
docker compose ps          # wait for healthy
```

Confirm the running build before and after the upgrade (see *Verify the deployed version*): the
`commit` reported by `/api/health` must change. Migrations run automatically at container start.
If `/api/health` does not return `200`, roll back by pinning the previous tag and restoring the
pre-upgrade backup.

## Verify the deployed version

Every image is stamped at build time with the app version, the commit it was built from, and the
build timestamp. Confirm what is actually running with either check:

```bash
# Footer of every page (also shown on the sign-in screen) and Settings → Version
curl -fsS http://localhost:3000/api/health | jq .version
# { "version": "0.1.0", "commit": "0c5772…", "shortCommit": "0c5772d", "buildTime": "…", "origin": "image" }
```

`origin` is `image` for a published container and `local` for a source checkout. If the commit does
not match the tag you expected, the container was not recreated: run
`docker compose pull && docker compose up -d --force-recreate` (compose only recreates a container
when the image digest or configuration changed).

## Backup

```bash
docker compose exec app node scripts/backup-db.mjs
docker compose cp app:/data/backups ./backups
```

## Restore

```bash
docker compose stop app
docker compose cp ./backups/<file>.sqlite app:/data/app.sqlite
docker compose start app
```

Named volume (default) keeps the database writable by the non-root container user. If you prefer
a bind mount, mount `./data:/data` and make it writable by uid 1001 first:

```bash
mkdir -p data && sudo chown -R 1001:1001 data
```

## Out of scope

- External databases, caches, or queues: the app is one container with a SQLite file.
- Multiple replicas sharing a volume.
- Built-in HTTPS.
