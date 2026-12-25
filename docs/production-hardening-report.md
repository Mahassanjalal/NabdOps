# Production hardening report

Date: 2026-12-25

Branch: `feat/production-hardening`

## 1. Executive summary

Signeva now uses cookie-based browser sessions with Argon2id passwords, backend RBAC and CSRF enforcement, bounded list APIs, cached dashboards, batched integration sync, structured logs, circuit breakers, job leases and low-cardinality latency metrics. The main security gaps found in the audit were closed and the critical API paths are covered by a repeatable integration script.

All builds pass. The API verification script passes 14/14 checks against a seeded local database. A browser smoke test confirmed that login stores only HttpOnly cookies (no tokens in browser storage), the workspace loads, the mobile navigation drawer opens and closes, and the browser console has no errors.

This is a strong production baseline, not a fully managed production platform. Remaining work is mainly external configuration: Redis, an OpenTelemetry collector, managed backups, a hosting-specific canary/rollback policy, and upgrades for development-tool advisories.

## 2. Architecture changes

- `apps/api/src/common/` now contains cookies/CSRF, config validation, SSRF guards, Redis and cache services, rate limiting, idempotency, job locks, metrics, circuit breakers, pagination and the central `WorkspaceAccessService`.
- `InfrastructureModule` provides Redis, cache, rate limit, job lock, metrics and outbound HTTP services globally.
- Prisma adds `IdempotencyKey` and `JobLock`, plus indexes used by list and health queries (migration `20261225120000_production_hardening`).
- Cookie mode is opt-in with `X-Auth-Mode: cookie`; Bearer API clients keep the existing JSON token response.
- The Angular app has `AuthSessionService`, a cookie-aware interceptor and an async auth guard. Tokens are no longer read from or written to `sessionStorage`.
- New operational files: `deploy/Dockerfile.api`, `deploy/Dockerfile.web`, `deploy/nginx.conf`, `deploy/docker-compose.yml`, `.github/workflows/ci.yml`, backup/restore scripts and the asset precompressor.

## 3. Performance improvements

- Redis is optional; without it the cache uses a bounded in-memory store with TTL and single-flight protection. Organization-scoped versioned keys are invalidated after successful workspace mutations via a global interceptor. Delivery health and team capacity overviews are cached (20–30 seconds).
- Project, work item, member, audit, mitigation and escalation lists use page/limit queries with a maximum page size of 200 and `X-Total-Count`/`X-Page`/`X-Limit`/`X-Total-Pages` response headers. Existing array response bodies are preserved.
- Integration sync deduplicates provider rows, reads existing IDs in one query and upserts in transaction chunks instead of two queries per item. Scheduled syncs resolve one manager per organization in a single query.
- Integration search is debounced (350 ms) with `switchMap`, so stale requests are cancelled. Loading, error and empty states are visible.
- API responses use gzip compression. The web build writes `.br` and `.gz` assets; nginx serves gzip statically and can serve Brotli when built with `ngx_brotli`.
- Observed local metrics after the verification run: p50 16.17 ms, p95 70.2 ms, p99 92.61 ms, 0 server errors. These are small-sample local numbers, not a load-test result.

## 4. Security improvements

- Argon2id (`ARGON2_*` configurable), unique salts, timing-safe dummy verification for unknown users. Legacy bcrypt hashes are verified with `bcryptjs` and upgraded on a successful login.
- Refresh tokens are stored as SHA-256 hashes; JWT algorithms are explicitly restricted to HS256 and token type claims are checked.
- Access and refresh cookies are HttpOnly, SameSite=Lax, scoped to `/api` and `/api/auth`; cookies are Secure in production. CSRF uses a double-submit cookie and rejects unsafe cookie-authenticated requests without a matching header.
- Central RBAC matrix; services call `WorkspaceAccessService.require`. Member write attempts return 403 in the integration test.
- DTO validation added for previously untyped delivery-health, capacity, report and share-link bodies. Global whitelist rejects unknown fields.
- Strict CORS allowlist, Helmet headers, JSON/urlencoded body limit, request timeouts, SSRF checks with DNS/private-IP blocking for SSO/OIDC, and a required OAuth state secret.
- Rate limits: global per IP, auth per IP, login per email and expensive operations. Redis-backed when configured; otherwise bounded in-memory buckets. Responses include `Retry-After` and rate-limit headers.
- Idempotency keys for authenticated mutations replay the stored result and return 409 for a concurrent duplicate with a different request hash.
- Removed native `bcrypt` and its vulnerable `tar` build chain by switching legacy verification to `bcryptjs`; production dependency audit now has 0 critical findings. Two high findings remain in Prisma CLI/config transitives (`deepmerge-ts`, `effect`) and are not used by the runtime API.

## 5. UI/UX improvements

- Skeletons for project tables, integration lists/work items, delivery health, capacity and reports.
- Optimistic project status and milestone updates with rollback on failure.
- Mobile navigation drawer with overlay, close-on-navigate behaviour and a reduced-motion media query.
- Existing empty states are preserved; integration search now distinguishes loading, error and empty results.
- Responsive tables retain horizontal scrolling; the drawer was verified at 390×844.

## 6. Scalability improvements

- API instances are stateless: JWT cookies, database-backed job leases and optional shared Redis for rate limits/cache versions.
- Integration syncs and scheduled report runs acquire `JobLock` leases, so replicas do not run the same job. A manual sync returns 409 while another instance holds the lease.
- Circuit breakers and shared outbound HTTP timeouts isolate provider, SSO, AI and email failures. Breaker state is exposed in metrics.
- Load-balancer guidance, health checks, graceful shutdown and a compose/nginx profile are documented.

## 7. Reliability improvements

- JSON logs include request ID, W3C trace ID, method, route, status, duration and user ID. 5xx errors are logged with a short stack.
- `/api/metrics` exposes request totals, 4xx/5xx counts, error rates, p50/p95/p99 latency, per-route latency, in-memory cache counters, memory usage and circuit-breaker state. Prometheus text and JSON formats are available.
- Server request, header and keep-alive timeouts are configurable. Outbound calls use 15–25 second abort signals.
- Database migration applied successfully; `prisma migrate status` reports the schema is up to date.
- CI applies migrations, seeds a disposable database, builds both apps, starts the API and runs the verification script.

## 8. Verification results

- `cd apps/api && pnpm build` — PASS.
- `cd apps/web && ng build` — PASS.
- `node scripts/precompress.mjs apps/web/dist/signeva-web` — PASS (5 Brotli + 5 gzip files; 605.9 KiB Brotli saving on that build).
- `node scripts/verify-api.mjs` — 14/14 checks PASS: health, security headers, cookie flags, `/auth/me`, anonymous rejection, CSRF, pagination headers, DTO validation, idempotency replay, refresh, RBAC, login rate limiting, metrics and logout.
- Browser smoke test — PASS: cookie login, HttpOnly access/refresh cookies, readable CSRF cookie, no access/refresh tokens in browser storage, workspace renders, 390 px drawer opens and closes, no console errors.
- Cache check — second delivery-health request produced a cache hit.
- `pnpm audit --prod --audit-level critical` — PASS (0 critical; 2 high in Prisma CLI/config transitives).
- Full dependency audit still reports development-tool advisories (including a Vite dev-server advisory); these packages are not present in the production API runtime.

Not verified: Redis enabled mode (no Redis in this VM), real provider/SSO/AI/email round trips, Docker image builds, backup/restore execution (`pg_dump`/`pg_restore` are not installed here), OTel collector export, and production load/soak tests.

## 9. Deployment instructions

1. Set the required environment values from `.env.example`: database URL, distinct strong JWT secrets, `INTEGRATION_ENCRYPTION_KEY`, public URLs, `CORS_ORIGINS`, `COOKIE_SECURE=true`, `TRUST_PROXY` and, ideally, `REDIS_URL` plus `METRICS_TOKEN`.
2. Run `pnpm install --frozen-lockfile` and `pnpm --filter @signeva/api prisma:generate`.
3. Run `pnpm --filter @signeva/api prisma:migrate:deploy` once before routing traffic to new replicas.
4. Build the API and web app; run `pnpm --filter @signeva/web precompress`. Use `deploy/Dockerfile.api` and `deploy/Dockerfile.web` when using containers.
5. Serve web and API on the same site (for example nginx `/` + `/api/`) so Lax cookies and CSRF work. Set the real proxy hop count in `TRUST_PROXY`.
6. Check `/api/health`, run `node scripts/verify-api.mjs`, then check `/api/metrics` latency/errors.
7. Schedule `scripts/backup-db.sh`, store encrypted backups off-host, and test `scripts/restore-db.sh` on a non-production database.
8. Roll out one instance at a time; keep the previous image. If health or smoke checks fail, switch traffic back to the previous image and keep logs. Do not run destructive schema rollback automatically.

## 10. Remaining work and risks

- No durable queue: scheduled work uses database leases but long PDF/email jobs still run in the scheduler process. Add BullMQ/worker isolation when volume requires it.
- Redis mode is implemented but not exercised in this environment. Test shared rate limits and cache invalidation with at least two API instances.
- OpenTelemetry SDK/collector export is not added; request/trace IDs and metrics exist, but spans are not exported to Jaeger/Tempo.
- Alerts and dashboards are not provisioned. Scrape `/api/metrics` with a Prometheus-compatible collector and alert on p95, 5xx rate and breaker state.
- Backup scripts require PostgreSQL client tools and a scheduled runner; restore was not executed here.
- Hosted blue/green/canary rollback is platform-specific and remains a deployment configuration task.
- Full dependency audit advisories remain in dev/build tooling; plan Angular, Prisma and Vite upgrades. Keep the Vite dev server off public networks.
- Images were not applicable: the app has no user content images; README screenshots are static repository assets. Static compression was added instead.

## 11. Requirement checklist

| # | Requirement | Status | Notes |
| --- | --- | --- | --- |
| 1 | Redis caching | DONE | Optional Redis, memory fallback, versioned org keys, invalidation, single-flight; Redis path not exercised locally |
| 2 | Debounced search | DONE | 350 ms, switchMap cancellation, loading/error/empty states |
| 3 | Lazy-load images | NOT APPLICABLE | No content images; README screenshots are static |
| 4 | WebP optimization | NOT APPLICABLE | No user image pipeline; Brotli/gzip asset compression added |
| 5 | API pagination | DONE | Bounded page sizes and headers for high-volume collections |
| 6 | Eliminate N+1 | DONE | Batched sync, single membership lookup per organization, eager includes |
| 7 | Brotli compression | PARTIAL | Precompressed `.br`/`.gz` assets and nginx gzip_static; Brotli static needs ngx_brotli |
| 8 | Skeleton loaders | DONE | Projects, integrations, health, capacity and reports |
| 9 | Optimistic UI | PARTIAL | Project status and milestones with rollback; not every action |
| 10 | Prevent layout shifts | PARTIAL | Skeletons and reserved scroll containers; no CLS measurement |
| 11 | Responsive layouts | DONE | Mobile drawer verified at 390 px; scrollable tables |
| 12 | Proper empty states | DONE | Existing empty states retained; search empty/error/loading added |
| 13 | Smooth transitions | DONE | Existing page transitions plus reduced-motion support |
| 14 | Argon2id hashing | DONE | Argon2id with configurable cost and bcrypt migration |
| 15 | API keys on server | DONE | Secrets stay in env; no tokens in browser storage |
| 16 | RBAC | DONE | Central policy and integration RBAC check |
| 17 | SQL injection prevention | DONE | Prisma parameterized queries; validation; only static `SELECT 1` raw query |
| 18 | Rate limiting | DONE | Global/auth/login-email/expensive limits; 429 verified |
| 19 | Secure cookies / CSRF | DONE | HttpOnly, SameSite, Secure in production, rotation, double-submit CSRF verified |
| 20 | Horizontal scaling | PARTIAL | Stateless API, optional Redis, DB leases; multi-instance run not tested |
| 21 | Background job queues | PARTIAL | DB leases prevent duplicates; no durable queue or dedicated worker |
| 22 | Stateless servers | PARTIAL | Core state is external; in-memory cache/rate-limit fallback is per instance |
| 23 | Load balancing | PARTIAL | Health checks, graceful shutdown, nginx profile; hosted LB not configured |
| 24 | Circuit breakers | DONE | All outbound fetches use timeout + breaker; state in metrics |
| 25 | Idempotency keys | DONE | Replay and conflict behaviour verified |
| 26 | Automated backups | PARTIAL | Encrypted/retention/S3-capable scripts; scheduler and restore test required |
| 27 | Structured logging | PARTIAL | JSON backend logs with request/trace IDs; frontend and log aggregation not added |
| 28 | OpenTelemetry tracing | PARTIAL | Trace/request IDs and metrics; no OTel SDK/collector |
| 29 | API timeouts | PARTIAL | Server and outbound timeouts; explicit database query timeout not configured |
| 30 | Integration tests | DONE | 14 API checks plus CI workflow; browser smoke test performed |
| 31 | Automated rollbacks | PARTIAL | Health checks, graceful shutdown, migration guidance; platform rollback not configured |
| 32 | Monitor p95 latency | PARTIAL | p50/p95/p99 endpoint and per-route metrics; alerts/dashboards not provisioned |
