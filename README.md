# Signeva

**Delivery intelligence for engineering organizations.** Signeva sits above the systems your teams already use and turns delivery activity into a clear picture of portfolio health, blockers, and capacity. It is designed to complement Jira, Azure DevOps, and people systems—not replace them.

## Product experience

- Workspace onboarding and multi-organization membership.
- Organization-scoped roles: OWNER, ADMIN, MANAGER, ANALYST, MEMBER.
- Member directory, role management, invitation tokens, and audit events.
- Workspace overview with portfolio health, delivery signals, activity, and attention items.
- Organization-scoped project portfolio with CRUD, status and priority, ownership, target dates, milestones, and automatic progress roll-up.
- Dedicated Projects, Delivery Health, Team Capacity, Integrations, Reports, Team & Access, and Organization screens.
- Jira Cloud, Azure DevOps, GitHub Issues and Linear connections with encrypted credentials, provider verification, incremental sync with a configurable schedule, field mapping, Jira/Azure DevOps OAuth, normalized records, sync history, and project auto-creation from unmatched items.
- Team capacity profiles, skills metadata, date-bounded project allocations, weekly utilisation forecasts, over-allocation warnings, PTO and public holiday calendars, sprint commitments, what-if scenarios, balancing suggestions, and allocation approvals.
- Executive dashboard and reports with live portfolio, delivery and capacity rollups, saved views, report schedules, PDF snapshots and CSV export, evidence-linked status drafts, and stakeholder share links.
- Delivery health with explainable risk drivers, confidence, trend, freshness thresholds, and a tunable anomaly feed with snoozes.
- Permission-aware AI assistant with cited workspace evidence, optional external model provider, approval-gated actions with undo, conversation history, and an evaluation suite.
- Arabic and English interface with RTL layout, invitation acceptance flow and email delivery, domain-restricted invitations, OIDC and SAML 2.0 single sign-on, and audit JSON/CSV export with recent-events viewer.
- Scheduled report runs with history and optional email delivery, dependency cycle detection, and an API seed script for local demos.
- Angular 20 + Tailwind CSS frontend; NestJS 11 + Prisma + PostgreSQL API.

> Workspace overview, portfolio, delivery health, team capacity, and report screens use live workspace data. Invitations and scheduled reports send email when `EMAIL_API_KEY` is configured; without it, links still work and runs record that delivery was skipped.

## Screenshots

The `screenshots/` folder contains captures of the running application.

### Landing, auth, and dashboard
- Landing page: ![Landing](screenshots/landing.png)
- Login: ![Login](screenshots/login-new.png)
- Dashboard overview: ![Dashboard](screenshots/dashboard-new.png)
- Projects: ![Projects](screenshots/projects-new.png)
- Reports: ![Reports](screenshots/reports-new.png)

### Delivery intelligence
- Capacity what-if and workload balancing: ![Capacity what-if](screenshots/capacity-what-if.png)
- Sprint commitments against real capacity: ![Sprint commitments](screenshots/capacity-sprints.png)
- Allocation approval queue: ![Allocation approvals](screenshots/allocation-approvals.png)
- Status drafts and stakeholder links: ![Reports communication](screenshots/reports-communication.png)
- PDF report snapshots: ![PDF snapshots](screenshots/report-pdf-snapshots.png)
- Portfolio PDF snapshot with charts: ![Portfolio PDF](screenshots/report-pdf-snapshot-portfolio.png)
- Read-only stakeholder report: ![Shared report](screenshots/shared-report.png)
- Dashboard in dark mode: ![Dashboard dark](screenshots/dashboard-dark.png)

### Core screens
- Overview: ![Overview](screenshots/03-overview.png)
- Projects: ![Projects](screenshots/04-projects.png)
- Project detail: ![Project detail](screenshots/05-project-detail.png)
- Delivery health: ![Delivery health](screenshots/06-delivery-health.png)
- Team capacity: ![Team capacity](screenshots/07-team-capacity.png)
- Integrations: ![Integrations](screenshots/08-integrations.png)
- AI assistant: ![Assistant](screenshots/09-assistant.png)
- Assistant answer: ![Assistant answer](screenshots/10-assistant-answer.png)
- Assistant approved action: ![Assistant approved](screenshots/11-assistant-approved.png)
- Reports: ![Reports](screenshots/12-reports.png)
- Reports portfolio: ![Reports portfolio](screenshots/13-reports-portfolio.png)
- Reports run now: ![Reports run](screenshots/14-reports-run.png)
- Team & access: ![Team & access](screenshots/15-team-access.png)
- Organization: ![Organization](screenshots/16-organization.png)
- Organization audit: ![Organization audit](screenshots/17-organization-audit.png)
- Invitation acceptance: ![Invite](screenshots/18-invite.png)
- Arabic overview: ![Arabic overview](screenshots/19-overview-arabic.png)
- Arabic reports: ![Arabic reports](screenshots/20-reports-arabic.png)
- Refreshed overview: ![Refreshed overview](screenshots/21-overview-refresh.png)
- Refreshed reports: ![Refreshed reports](screenshots/22-reports-refresh.png)

## Repository layout

- `apps/web` — Angular application.
- `apps/api` — NestJS API and Prisma schema/migrations.
- `packages/shared` — shared TypeScript contracts.
- `docs` — product roadmap, development setup, and module documentation.

## Local development

1. Use Node.js 22+ and pnpm 10+.
2. Copy `.env.example` to `.env`, set strong JWT secrets, configure PostgreSQL, and set `INTEGRATION_ENCRYPTION_KEY` to a 64-character hex key (generate using `openssl rand -hex 32`).
3. Run `pnpm install`.
4. Generate Prisma Client: `pnpm --filter @signeva/api prisma:generate`.
5. Apply the local migration: `pnpm --filter @signeva/api prisma:migrate`.
6. Seed demo data (optional): `pnpm --filter @signeva/api prisma:seed`.
7. Start both apps: `pnpm dev`.

The API is served under `/api` on port 3001 by default; health check: `/api/health`. Browser sessions use HttpOnly cookies with a double-submit CSRF token. API scripts may still use Bearer tokens.

Run the critical API verification against a disposable backend with `pnpm verify:api` (or `node scripts/verify-api.mjs`). Build the web app and precompress Brotli/gzip assets with `pnpm --filter @signeva/web build && pnpm --filter @signeva/web precompress`.

Production hardening details are in [the engineering audit](docs/engineering-audit.md), [the hardening report](docs/production-hardening-report.md) and [deployment profiles](docs/deployment-profiles.md). Container and proxy examples are under `deploy/`.

## Production hardening

- Argon2id passwords with on-login migration from legacy bcrypt hashes.
- HttpOnly, SameSite cookies plus CSRF protection; no auth tokens in browser storage.
- Central RBAC policy, input validation, SSRF checks, Helmet headers, strict CORS, rate limits and idempotency keys.
- Organization-scoped caching with optional Redis, pagination, batched integration sync, JSON logs with trace ids, circuit breakers and p50/p95/p99 metrics at `/api/metrics`.
- Database job leases prevent duplicate scheduled syncs/report runs across instances.

## Current implementation boundaries

The organization and membership APIs enforce organization membership and role permissions. The team capacity dashboard uses live membership, profile, project, and allocation data. Delivery health, reports, and integration modules use live project, capacity, and provider data. See [the roadmap](docs/roadmap.md), [executive reports notes](docs/executive-reports-plan.md), [AI assistant notes](docs/ai-assistant-plan.md), [enterprise readiness notes](docs/enterprise-readiness-plan.md), [deployment profiles](docs/deployment-profiles.md), [completion pass notes](docs/completion-pass.md), [expansion priorities](docs/expansion-priorities.md), and [organization RBAC notes](docs/organization-rbac.md).
