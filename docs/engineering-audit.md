# Engineering audit and production-hardening plan

Date: 2026-12-25
Branch: `feat/production-hardening`
Scope: the Signeva repository (`apps/api`, `apps/web`, `packages/shared`, `docs`).

## 1. Current architecture overview

- **Frontend:** Angular 20 standalone components, signals, Tailwind CSS v4, one single-page app in `apps/web`. Routes are defined in `apps/web/src/main.ts`. API calls go through an HTTP interceptor. The app covers landing/auth, workspace overview, projects, delivery health, team capacity, integrations, assistant, reports, organization settings, invitation acceptance, and public share links.
- **Backend:** NestJS 11 + Prisma 6 + PostgreSQL in `apps/api`. The API prefix is `/api`. Auth uses JWT access/refresh tokens today with bcrypt hashes. Workspace access is checked inside each service with repeated membership lookups. Modules: auth/SSO, organizations/RBAC, projects, integrations, delivery health, team capacity, reports, assistant, health, email.
- **Data:** PostgreSQL with versioned Prisma migrations through `20261225100000_saml_assertion_replay`. Tables cover users, organizations, memberships, invitations, audit events, projects/milestones, integrations/work items/sync runs, capacity/PTO/holidays/sprints/allocation requests, delivery health/anomalies/dependencies/escalations/mitigations, reports/views/schedules/runs/snapshots/status drafts/share links, assistant conversations/messages/actions, and SAML used assertions.
- **Integrations:** Jira Cloud, Azure DevOps, GitHub Issues, Linear. Secrets are encrypted at rest with AES-256-GCM. OAuth refresh is supported for Jira and Azure DevOps. Scheduled sync and report schedules run with in-process `setInterval` timers.
- **UI/UX:** Tailwind design system in `apps/web/src/styles.css`, Arabic/English RTL support via `I18nService`, dark mode, reusable UI components, page animations. No content images are used in the running app (only README screenshots).
- **Deployment/docs:** Environment configuration documented in `docs/deployment-profiles.md` and `.env.example`. No Docker, CI workflow, backup scripts, or deployment automation exist yet.

## 2. Baseline

- Builds: API `nest build` and web `ng build` passed before this branch.
- Tests: no automated test suite or CI workflow exists. `ng test` has no test files; the API has no test runner. The only automated check is `apps/api/scripts/evaluate-assistant.mjs`, which needs a running API and seeded data.
- Security baseline: passwords use bcrypt cost 12; refresh tokens are stored as bcrypt hashes; access/refresh tokens are stored in `sessionStorage` and sent as Bearer headers; no CSRF protection; cookies are not used; no rate limiting; no Helmet headers; CORS falls back to reflecting any origin when `APP_PUBLIC_URL` is unset; OAuth state falls back to a hardcoded HMAC secret when `JWT_ACCESS_SECRET` is unset.
- Performance baseline: health endpoint is a single `SELECT 1`; login does one user lookup plus bcrypt compare; dashboard/report/assistant endpoints recompute delivery health and capacity rollups on each request from several unbounded queries; integration sync does one lookup + one upsert per work item; no HTTP compression; no caching; no pagination metadata on list endpoints.
- Reliability baseline: plain-text `console.log` request logging; no request IDs, trace context, metrics, or p95 latency measurement; scheduler timers run on every instance with no distributed lease; no idempotency protection on mutating requests except state checks; no backup or rollback scripts.
- Local dependency audit: `pnpm audit` is unavailable without a registry response in this environment; it will be run again after dependency updates and reported in the final report.

## 3. Critical issues and technical debt

### Security

1. Tokens are stored in `sessionStorage`, where any XSS can read them. No HttpOnly cookie flow exists. CSRF protection is absent.
2. Passwords use bcrypt, not Argon2id. No password-hash upgrade path exists.
3. No rate limiting on login, registration, SSO, refresh, assistant, sync, or other expensive endpoints.
4. OAuth state falls back to a known hardcoded HMAC secret if `JWT_ACCESS_SECRET` is missing; config validation at startup is missing.
5. CORS defaults to `origin: true` when `APP_PUBLIC_URL` is not set, allowing credentialed cross-origin calls from any origin.
6. OIDC discovery/JWKS/token endpoints are fetched without SSRF checks or redirect blocking.
7. SSO callback uses the user from the signed OAuth state without rechecking current workspace membership/role before creating a connection.
8. Many controller bodies are typed `any`, so global validation/whitelisting is bypassed for delivery-health, capacity, status-draft, share-link, and similar endpoints.
9. No security headers (CSP/frame/nosniff/HSTS) or request body limit.
10. Assistant approvals and allocation decisions are not protected against concurrent duplicate execution. No idempotency-key support exists on mutating APIs.

### Performance

1. Unbounded collection endpoints (`projects`, `members`, `work-items` capped at 200, audit events up to 1000) have no page/limit controls or pagination metadata.
2. `DeliveryHealthService.overview` and `TeamCapacityService.overview` recompute full rollups repeatedly (reports, assistant, share links, anomalies, team screens) with no cache. `ReportsService.executive` calls both.
3. Integration sync performs an N+1 pattern: `findUnique` + `upsert` per work item. Scheduled sync iterates connections with a membership query per connection.
4. No response compression (Brotli/gzip).
5. Integration work-item search fires an API request on every keystroke and does not cancel stale requests.
6. Client-side search filters many pages without debounce.
7. No batching/chunking for integration sync; no query-count tests.

### Scalability

1. In-process scheduler timers run on every API instance, so multiple instances would duplicate scheduled syncs and report runs.
2. No background job queue; integration sync and report generation/email run inside request/timer flows. No retry/backoff beyond recorded run status.
3. App instances are mostly stateless, but SSO discovery/JWKS caches and rate-limit/cache state would be instance-local without a shared store.
4. No distributed locks or idempotency keys for concurrent multi-instance work.

### Reliability and operations

1. No structured logging, request IDs, correlation/trace IDs, or log redaction.
2. No latency metrics (p50/p95/p99), error-rate tracking, or health/ready endpoints beyond `/api/health`.
3. External calls have timeouts, but no circuit breakers or retry guard. Server request/header timeouts and graceful shutdown hooks are not configured.
4. No automated tests, CI/CD, Docker configuration, backup/restore scripts, or rollback runbook.
5. Database migrations are not checked for backward compatibility in CI.
6. No backup verification or encryption automation; no RPO/RTO documentation.
7. OpenTelemetry is not integrated.

### UI/UX

1. Loading states are plain text blocks, not skeletons that reserve layout; several screens lack explicit loading/empty/error states.
2. Optimistic updates are missing for assistant action approve/reject/undo and project/milestone status.
3. Mobile navigation is missing: the sidebar is hidden below `lg` with no menu.
4. Reduced-motion preferences are not respected. Page animation exists but no reduced-motion override.
5. Some tables/lists do not have robust horizontal overflow handling or mobile-friendly controls; empty states mostly give text, not a next action.
6. No lazy images/WebP work is needed in the app today (no content images); README screenshots are static documentation assets.

## 4. Recommended improvements and priorities

| Priority | Area | Requirement | Change |
| --- | --- | --- | --- |
| Critical | Auth | 14 | Argon2id password hashing with OWASP parameters and bcrypt-to-Argon2 migration on login; timing-safe dummy verification |
| Critical | Auth/session | 19 | HttpOnly/Secure/SameSite cookies for access/refresh tokens, CSRF double-submit token, cookie-mode frontend with no token storage; Bearer compatibility for API clients |
| Critical | API security | 15, 18 | Startup config validation, strict CORS, Helmet headers, body limits, trust proxy option, rate limiting with 429 + Retry-After |
| Critical | SSRF/OAuth | 17 | External URL validation + DNS private-range blocking, redirects blocked, OAuth callback membership recheck, OAuth state secret required |
| Critical | Concurrency | 25 | Idempotency-Key support for mutating requests + atomic assistant action decisions |
| High | Performance | 1, 5, 6 | Optional Redis cache with in-memory fail-open fallback, TTL + versioned invalidation for delivery health/capacity rollups; pagination metadata and caps; N+1 removal in integration sync and scheduler |
| High | Performance | 2, 7 | Debounced/cancelled integration search; Brotli + gzip response compression and precompressed web assets |
| High | Scalability | 20, 21, 22 | PostgreSQL lease locks for schedulers/syncs; stateless server support; documented queue/worker boundary |
| High | Reliability | 26–30, 32 | Structured JSON logging with request/trace IDs, request metrics + Prometheus endpoint with p50/p95/p99, server timeouts, graceful shutdown, circuit breakers, backup/restore scripts, integration test suite + CI |
| High | UI/UX | 8, 9, 11, 12, 13 | Skeletons, optimistic assistant/project updates, mobile nav, reduced-motion support, better empty states, layout stability |
| Medium | Input validation | 16, 17 | Centralized workspace access policy, DTO validation for untyped bodies |
| Medium | Supply chain | 17 | Dependency audit, pinned lockfile notes, secret handling review |
| Low | Deployment | 31 | Docker/Compose + operations runbook with health checks, migration-compatible rolling/blue-green and rollback steps; auto-rollback depends on the hosting platform |
| N/A | Images | 3, 4 | No content images in the app; README screenshots stay as docs. Add precompression for static web assets |
| N/A/Partial | Tracing | 28 | W3C trace/request ID propagation in logs and outbound headers + metrics; full OTel exporter wiring documented as follow-on because no collector/backend exists in this environment |

## 5. Implementation plan and dependencies

1. **Foundation:** Save the engineering master prompt as `AGENTS.md`; add audit/plan and baseline notes.
2. **Security core (14, 15, 16, 17, 18, 19, 25):** install `argon2`, `helmet`, `ioredis`; add config validation; cookie/CSRF session flow; update frontend auth/session/interceptor; rate-limit interceptor; security headers/CORS/body limits; SSRF checks; centralized access policy; idempotency model/migration/interceptor + atomic assistant decisions. Build and run focused checks.
3. **Performance (1, 5, 6, 7, 2):** cache service + invalidation; pagination helper applied to high-volume endpoints; integration sync batching/scheduler query reduction; debounced search; Brotli/gzip middleware; web precompress script.
4. **Scalability/Reliability (20, 21, 22, 24, 26–32):** scheduler lease model/migration + lock service; circuit breaker; structured logger + request/trace IDs; metrics endpoint; server timeouts/shutdown; backup/restore scripts; integration test script; CI workflow; Docker/Compose; operations docs.
5. **UI/UX (8–13):** skeleton loaders; optimistic actions; reduced motion; mobile navigation; empty state improvements; responsive table checks.
6. **Validation:** Prisma generate/migrate deploy on local DB; API build; web build (including precompress); start API and web; run verification script (with rate-limit/CSRF/cookie/pagination/RBAC checks); browser smoke check of changed screens; `pnpm audit` if registry reachable.
7. **Delivery:** commit in logical commits, push branch, open PR into `main`, and deliver the final engineering report with requirement statuses and evidence.

## 6. Acceptance criteria

- No access/refresh token is written to `sessionStorage`/`localStorage` by the web app; cookies are HttpOnly/Secure(prod)/SameSite=Lax; CSRF header required for cookie-authenticated unsafe requests.
- New passwords verify as Argon2id (`$argon2id$`); legacy bcrypt users migrate on successful login.
- 429 responses include `Retry-After`; public/auth/expensive routes are limited.
- High-volume list endpoints accept `page`/`limit`, cap page size, return pagination headers, and never load unbounded data (except explicit export with documented cap).
- Delivery health/capacity rollups use cache with invalidation; cache failures fall back to database reads.
- Scheduler/sync jobs are safe under concurrent instances via DB leases.
- Logs are JSON with request/trace IDs; `/api/metrics` exposes latency percentiles and error counts; `/api/health` remains compatible.
- `nest build`, `ng build` (with precompression), and the API integration script pass; UI checks cover login cookie flow, key pages, and mobile layout.
