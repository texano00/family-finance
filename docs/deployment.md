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

New GHCR packages are private. Either make the package public once:

1. Open your GitHub profile → **Packages** → **family-finance** → **Package settings**.
2. **Change visibility** → **Public**.

Or authenticate before pulling:

```bash
echo "$GHCR_TOKEN" | docker login ghcr.io -u <github-user> --password-stdin
```

With a public package `docker compose pull` works without credentials.

## Quickstart

```bash
mkdir personal-finance && cd personal-finance

curl -fsSLo docker-compose.yml \
  https://raw.githubusercontent.com/texano00/family-finance/main/docker-compose.yml

cat > .env <<'EOF'
SESSION_SECRET=replace-with-at-least-32-random-characters
APP_URL=http://localhost:3000
EOF

docker compose pull
docker compose up -d
docker compose ps          # wait for "healthy"
```

`docker compose ps` reports `healthy` once `/api/health` returns `200`, usually within a minute.
Open `APP_URL`, sign up, and create your family. Invite the other members from **Members**.

Without SMTP the invitation email is not sent; the member list shows a copyable invitation link.

The compose file pins `:latest`. For production, edit the `image:` line to the `sha-<short>` or
`X.Y.Z` tag you want to run, then `docker compose pull && docker compose up -d`.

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
docker compose pull
docker compose up -d
docker compose ps          # wait for healthy
```

Migrations run automatically at container start. If `/api/health` does not return `200`, roll back
by pinning the previous tag and restoring the pre-upgrade backup.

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
