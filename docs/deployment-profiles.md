# Deployment profiles

Signeva uses environment variables for deployment configuration. Pick one profile below, then set its values in the API host. Apply database migrations with `pnpm --filter @signeva/api prisma:migrate:deploy` before starting a new release.

## Development
- `NODE_ENV=development`
- `DATABASE_URL` points to a local PostgreSQL database.
- `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` are strong random values.
- `INTEGRATION_ENCRYPTION_KEY` is 64 hex characters (`openssl rand -hex 32`).
- `API_PUBLIC_URL=http://localhost:3000`
- `APP_PUBLIC_URL=http://localhost:4200`
- `AI_API_KEY` is optional. Without it the assistant uses the local grounded engine.
- Run `pnpm --filter @signeva/api prisma:migrate` for development migrations.

## Staging
- `NODE_ENV=production` with staging secrets and a staging database.
- Set `API_PUBLIC_URL` and `APP_PUBLIC_URL` to the staging HTTPS hosts.
- Configure the OIDC provider redirect URI as `API_PUBLIC_URL/api/auth/sso/callback`.
- Set `AI_API_KEY`, `AI_BASE_URL` and `AI_MODEL` if the assistant should use an external model.
- Run `prisma:migrate:deploy` and smoke test `/api/health`, login, SSO start and an assistant question.
- Use separate staging OIDC and AI provider keys from production.

## Production
- `NODE_ENV=production` with production secrets stored in a secret manager, never in source files.
- Use a managed PostgreSQL database with backups and TLS.
- Terminate TLS at the proxy and serve the Angular build from a static host.
- Set `API_PUBLIC_URL` and `APP_PUBLIC_URL` to the public HTTPS URLs, with no trailing slash.
- Rotate `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` and `INTEGRATION_ENCRYPTION_KEY` through a planned rotation. Changing the encryption key invalidates stored integration and SSO secrets.
- Configure OIDC redirect URI as `API_PUBLIC_URL/api/auth/sso/callback`.
- Restrict CORS and proxy only `/api` to the API host.
- Run `prisma:migrate:deploy` once per release before routing traffic.
- Verify `/api/health` from the load balancer and watch API logs for failed sync, SSO and assistant-provider calls.
- Export audit events regularly through Organization settings or the audit API.

## Security and scaling settings
- `CORS_ORIGINS` is a comma-separated allowlist. Credentialed cookies require an exact origin match; `APP_PUBLIC_URL` is added automatically.
- `COOKIE_SECURE=true` (or `NODE_ENV=production`) sets Secure, HttpOnly, SameSite=Lax cookies. Serve the web app and API on the same site, or use a same-site reverse proxy path such as `/api`.
- `TRUST_PROXY=1` behind one reverse proxy makes `req.ip` and rate limiting use `X-Forwarded-For`. Set the real hop count, never an arbitrary string.
- `REDIS_URL` is optional. It shares rate limits, idempotency-independent caches and version invalidation across instances. Without it, the API uses bounded in-memory fallbacks and still fails open.
- `JWT_ACCESS_TTL`/`JWT_REFRESH_TTL` and `JWT_ACCESS_TTL_SECONDS`/`JWT_REFRESH_TTL_SECONDS` must agree. Access and refresh cookies use different paths.
- CSRF uses a double-submit cookie. Browser clients must send `X-CSRF-Token` from the readable `signeva_csrf` cookie on unsafe requests. Bearer API clients are unaffected.
- `METRICS_TOKEN` protects `GET /api/metrics`. In production, the endpoint returns 404 when the token is empty. It exposes request totals, error rates, p50/p95/p99 latency, per-route latency, cache hits, memory and circuit-breaker state.
- `ARGON2_*` sets Argon2id cost. Benchmark on production hardware before changing defaults.
- `RATE_LIMIT_*` values tune global, authentication, per-email login and expensive-operation limits.

## Horizontal scaling and scheduled work
- API instances are stateless: sessions are JWTs in HttpOnly cookies and shared coordination uses PostgreSQL `JobLock` leases.
- Scheduled integration syncs and report runs acquire a database lease, so two replicas do not run the same job. A lease is not a durable queue; use an external worker or queue when report/email volume grows.
- Migrations must run once before new replicas receive traffic. Run `prisma migrate deploy`, then a canary or rolling replacement.
- Health checks: `/api/health` checks the database. Remove an instance from the load balancer before shutdown; Nest shutdown hooks close HTTP and Prisma connections.

## Backups and recovery
- Run `scripts/backup-db.sh` on a schedule with `pg_dump` installed. Set `BACKUP_KEEP_DAYS`, optional `BACKUP_ENCRYPTION_RECIPIENT` (GPG) and optional `BACKUP_S3_URI` (AWS CLI).
- Store backups off the database host, encrypt them and restrict access. Verify each backup with `sha256sum -c`.
- Restore with `scripts/restore-db.sh <file> --confirm` against a non-production target first. Run migrations, `/api/health` and a smoke test after restore.
- Define RPO/RTO with the hosting provider. A daily encrypted backup gives an RPO of up to 24 hours; managed point-in-time recovery gives minutes. Suggested starting RTO is 2 hours.
- `pg_dump`/`pg_restore` are not present in every runtime image. Install PostgreSQL client tools on the backup runner.

## Deployment and rollback
- Container profile: `deploy/docker-compose.yml`, `deploy/Dockerfile.api`, `deploy/Dockerfile.web`, `deploy/nginx.conf`. The web image precompresses Brotli and gzip assets; nginx serves gzip statically and can serve Brotli when built with `ngx_brotli`.
- The API compresses responses with gzip at the application layer. Prefer a CDN/reverse proxy for Brotli on static assets.
- Keep migrations backward compatible: add columns/tables first, backfill, then switch reads, then remove old fields in a later release.
- Roll out one instance at a time. Check `/api/health` and p95 latency before continuing. If health or the smoke test fails, redeploy the previous image and keep logs. Database rollback is a manual, data-aware operation; do not delete columns automatically.
- The repository CI workflow builds both apps, applies migrations, starts the API and runs `scripts/verify-api.mjs`. Hosted blue/green or canary rollback is platform-specific and must be configured in the hosting platform.

## Required variables
| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `CORS_ORIGINS` | Recommended | Credentialed browser origin allowlist |
| `COOKIE_SECURE` | Recommended | Force Secure cookies outside production |
| `REDIS_URL` | No | Shared cache and rate limits across instances |
| `METRICS_TOKEN` | Production | Bearer token for `/api/metrics` |
| `TRUST_PROXY` | Behind proxy | Proxy hop count or trusted setting |
| `JWT_ACCESS_SECRET` | Yes | Access token signing secret |
| `JWT_REFRESH_SECRET` | Yes | Refresh token signing secret |
| `INTEGRATION_ENCRYPTION_KEY` | Yes | AES-256-GCM key for integration and SSO secrets |
| `API_PORT` | No | API listen port (default 3001) |
| `API_PUBLIC_URL` | Yes for SSO | Public API base URL |
| `APP_PUBLIC_URL` | Yes for SSO | Public web base URL |
| `AI_API_KEY` | No | OpenAI-compatible provider key |
| `AI_BASE_URL` | No | Provider base URL |
| `AI_MODEL` | No | Model name |
| `EMAIL_API_KEY` | No | Resend-style email provider key |
| `EMAIL_API_BASE_URL` | No | Email provider base URL (default `https://api.resend.com`) |
| `EMAIL_FROM` | No | Sender address for invitations and reports |
| `DISABLE_SCHEDULER` | No | Set `true` to disable the in-process schedule runner |

## Database migrations
- `apps/api/prisma/migrations/20261224180000_ai_assistant` adds `AssistantAction`.
- `apps/api/prisma/migrations/20261224190000_enterprise_readiness` adds tenant domain and SSO fields to `Organization`.
- `apps/api/prisma/migrations/20261224200000_report_schedule_runs` adds scheduled report run history.
