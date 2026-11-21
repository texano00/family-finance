# Docker Compose Contract

**Date**: 2026-11-21 | **Plan**: [plan.md](../plan.md) | **Spec**: [spec.md](../spec.md)

The Compose file runs the published image only; there is no local build step in the documented
path. Everything below is what the deployment guide must guarantee.

## Service shape

```yaml
services:
  app:
    image: ghcr.io/<owner>/<repo>:latest   # pin a version tag in production
    container_name: personal-finance
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      DATABASE_PATH: /data/app.sqlite
      SESSION_SECRET: ${SESSION_SECRET:?set SESSION_SECRET}
      APP_URL: ${APP_URL:-http://localhost:3000}
      # optional SMTP_* settings
    volumes:
      - personal-finance-data:/data
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 20s
    security_opt:
      - no-new-privileges:true
```

The file is committed at the repository root and validated in CI with
`docker compose -f docker-compose.yml config -q`.

## Environment variables

Required and optional values are defined in [data-model.md](../data-model.md#deployment-configuration).
The guide must state that `SESSION_SECRET` has no default and that `APP_URL` is used in invitation
links.

## Guarantees the guide must make true

| Guarantee | Verification |
|---|---|
| Fresh install reachable in under 10 minutes | Follow the guide on a clean machine (SC-009) |
| Healthy within 60 seconds | `docker compose ps` shows `healthy` (SC-011) |
| Data survives `down` + `up` | Volume keeps `app.sqlite` (SC-010) |
| Data survives image upgrade | Pull newer tag, `up -d`, migrations run at start |
| Email optional | Without SMTP, the invitation copy-link fallback works |
| Backup works | `docker compose exec app node scripts/backup-db.mjs` writes to `/data/backups` |
| Restore works | Stop, copy the backup into the volume, start |
| Version pinning | Guide shows `image: …:1.4.0` and explains `latest` moves |
| Architecture | Guide states amd64 and arm64 are published |

## Upgrade procedure (documented)

1. Note the current image tag.
2. `docker compose pull`
3. `docker compose up -d`
4. Verify `/api/health` returns `200`
5. If degraded, roll back to the previous tag and restore the pre-upgrade backup.

## Backup procedure (documented)

- Manual: `docker compose exec app node scripts/backup-db.js`
- Location: `/data/backups/personal-finance-YYYYMMDD-HHMMSS.sqlite`
- The guide recommends a host-level copy of `./data` (or a volume snapshot) on a schedule.
- Restore requires stopping the container before replacing the file.

## Out of scope (documented as such)

- External databases, caches, or reverse proxies: the app is single-container.
- Running multiple replicas against the same SQLite file.
- Automatic TLS termination: the guide notes that a reverse proxy is the operator's choice.
