# Completion pass — gap audit and fixes

**Branch:** `feat/completion-pass` (stacked on `feat/ai-assistant-enterprise-readiness`)
**Status:** Implemented, built, and checked against a live local run with seeded demo data. Screenshots are in [`screenshots/`](../screenshots).

## Fresh-eye gap audit

I reviewed every roadmap item and every screen, then ran the API and web app against a local PostgreSQL database. Findings:

1. **API could not start.** `ValidationPipe` with `transform: true` requires `class-transformer`, which was missing from the API dependencies. Fixed by adding `class-transformer`.
2. **bcrypt native binding was missing** after a fresh pnpm install, so register and login failed at runtime. Added `pnpm.onlyBuiltDependencies` for bcrypt and Prisma so native install scripts run. Verified login works.
3. **Invitation acceptance had an API but no UI and no email.** Added an `/invite/:token` page, login/register return-to support, invitation email delivery, pending invitation list, and revoke action.
4. **Logout did not revoke the refresh token.** The shell now calls `POST /api/auth/logout` before clearing the session.
5. **Dependency mapping allowed cycles and duplicate links.** Added duplicate checks and cycle detection before creating a dependency.
6. **Scheduled reports never ran and sent no email.** Added `ReportScheduleRun` history, a Run-now action, an in-process scheduler for due schedules, CSV attachment composition, and optional email delivery.
7. **Email delivery was missing for invitations and reports.** Added a provider-agnostic email service using an OpenAI-free, Resend-style HTTP API (`EMAIL_API_KEY`, `EMAIL_API_BASE_URL`, `EMAIL_FROM`). Without a key, links still work and report runs record `SKIPPED` with the reason.
8. **Audit export showed no events.** Organization settings now loads recent audit events as JSON alongside CSV export.
9. **Legacy screens were not translated.** Added English/Arabic translations for Projects, Delivery Health, Team Capacity, and Integrations headers, KPIs, panels, table columns, empty states and primary actions.
10. **No demo data or runnable seed.** Added `apps/api/prisma/seed.mjs` and `prisma:seed` script with a realistic portfolio, work items, capacity allocations, escalations, dependencies, reports, invitations and audit events.

## Added API routes
- `GET /api/organizations/:id/invitations` — list invitations (OWNER/ADMIN/MANAGER).
- `DELETE /api/organizations/:id/invitations/:invitationId` — revoke a pending invitation.
- `POST /api/organizations/:orgId/reports/schedules/:id/run` — run a scheduled report now; records a run history row and sends email when configured.
- `POST /api/auth/sso/exchange` and the other assistant/enterprise routes from the previous stacked PR remain valid.

## Verification performed
- `prisma generate` passed.
- `@signeva/api` build passed.
- `@signeva/web` build passed.
- All 10 migrations applied to local PostgreSQL 19 (embedded) including the new `20261224200000_report_schedule_runs`.
- Seed script created the demo workspace and all records.
- API smoke checks passed: login, health rollup, executive report, assistant grounded answer with 7 citations and a proposed escalation action, report schedule Run-now (`SUCCEEDED`, `SKIPPED` delivery because `EMAIL_API_KEY` is not set, 5 rows), invitation list, audit JSON, and dependency cycle rejection (`400 This dependency would create a cycle between projects`).
- Live UI screenshots captured via the preview browser: 20 PNG files in `screenshots/`.

## Demo login
After running `pnpm --filter @signeva/api prisma:seed`:
- Owner: `owner@acme.demo` / `Password123!`
- Manager: `manager@acme.demo` / `Password123!`
- Analyst: `analyst@acme.demo` / `Password123!`
- Member: `dev@acme.demo` / `Password123!`
- Demo invitation link: `/invite/demo-invite-token-2026`

## Screenshots

| File | Screen |
| --- | --- |
| `01-login.png` | Login with SSO form |
| `02-register.png` | Create workspace |
| `03-overview.png` | Live workspace overview |
| `04-projects.png` | Projects portfolio |
| `05-project-detail.png` | Project detail drawer and milestones |
| `06-delivery-health.png` | Delivery health, blockers, overdue, escalations, dependencies |
| `07-team-capacity.png` | Team capacity and forecast |
| `08-integrations.png` | Integration hub |
| `09-assistant.png` | AI assistant |
| `10-assistant-answer.png` | Grounded answer with citations and proposed action |
| `11-assistant-approved.png` | Action approved and executed |
| `12-reports.png` | Executive dashboard and reports |
| `13-reports-portfolio.png` | Reports portfolio tab |
| `14-reports-run.png` | Scheduled report Run-now |
| `15-team-access.png` | Team & access with pending invitations |
| `16-organization.png` | Organization settings, tenant controls, SSO |
| `17-organization-audit.png` | Audit events loaded in organization settings |
| `18-invite.png` | Invitation acceptance page |
| `19-overview-arabic.png` | Arabic RTL workspace overview |
| `20-reports-arabic.png` | Arabic RTL reports |

## Remaining follow-on work
- Email provider credentials are not present in this environment, so actual email sending was not verified. Schedule runs and invitation responses show the delivery status and reason.
- SAML SSO and DNS domain verification remain future work.
- Integration scheduled/incremental sync, webhooks, OAuth and field mapping remain future work.
- Capacity PTO calendars, allocation approvals and workload balancing recommendations remain future work.
- The in-process report scheduler should be disabled (`DISABLE_SCHEDULER=true`) when an external worker is used in production.
