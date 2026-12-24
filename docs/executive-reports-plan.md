# Executive Dashboard & Reports — implementation plan

**Branch:** `feat/executive-dashboard-reports`
**Status:** Implemented; build and Prisma generation verified. Migration and runtime checks need a PostgreSQL database.

## Goal
Give leadership a live, organization-scoped executive view of portfolio health, delivery signals and team capacity, with reusable saved views, report schedules and CSV export.

## Milestones
1. **Live executive rollup** — combines live delivery-health and team-capacity rollups into portfolio, delivery, capacity, risk and escalation summaries. Complete.
2. **Live workspace overview** — replaces the illustrative snapshot metrics, project list and alert list on the workspace overview with live data from the executive rollup. Complete.
3. **Saved views** — shareable organization-scoped report views that store report type and current filters (search, status, health band, section). Complete.
4. **Scheduled reports** — organization-scoped schedule records with report type, frequency (daily, weekly, monthly), recipients, enabled state and next run time. Complete.
5. **Export** — CSV export for portfolio, capacity, blockers, overdue work and risks. Complete.
6. **Reports UI** — dedicated Reports route with section tabs, filters, KPI cards, risk list, saved views and schedule management. Complete.
7. **Governance** — organization membership checks on all routes; OWNER/ADMIN/MANAGER required for writes; saved view and schedule changes write audit events. Complete.
8. **Documentation** — plan, roadmap and README updates. Complete.

## API
- `GET /api/organizations/:orgId/reports/executive` — live executive rollup.
- `GET /api/organizations/:orgId/reports/export?type=portfolio|capacity|blockers|overdue|risks` — CSV file payload `{ filename, mimeType, content }`.
- `GET /api/organizations/:orgId/reports/views` — list saved views.
- `POST /api/organizations/:orgId/reports/views` — create a saved view.
- `PATCH /api/organizations/:orgId/reports/views/:id` — update a saved view.
- `DELETE /api/organizations/:orgId/reports/views/:id` — delete a saved view.
- `GET /api/organizations/:orgId/reports/schedules` — list report schedules.
- `POST /api/organizations/:orgId/reports/schedules` — create a report schedule.
- `PATCH /api/organizations/:orgId/reports/schedules/:id` — update or pause a report schedule.
- `DELETE /api/organizations/:orgId/reports/schedules/:id` — delete a report schedule.

## Rules and boundaries
- Every metric is derived from live workspace data: projects, milestones, imported work items, dependencies, escalations, capacity profiles and allocations.
- Executive confidence uses the same transparent rule-based heuristic described in the delivery health plan.
- Saved view names are unique per workspace. Views store filters only; they never bypass organization membership or role checks.
- Schedule records store cadence, recipients, enabled state and next run time. The API runs due schedules in-process and records `ReportScheduleRun` history. Email is sent when `EMAIL_API_KEY` is configured; otherwise the run records `SKIPPED` with the reason.
- All reports reads require organization membership. Saved view and schedule changes require OWNER, ADMIN or MANAGER and write audit events.

## Follow-on
- External background worker option (`DISABLE_SCHEDULER=true`) and PDF report snapshots with branding.
- Historical report snapshots and trend charts.
- Custom date ranges and per-project report scoping.
