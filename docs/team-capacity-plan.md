# Team Capacity & Workload Intelligence

## Scope
Deliver a live team capacity module using workspace membership, projects and date-bounded allocations.

## Milestones
1. Capacity profiles: configurable weekly capacity (1–80 hours), role/title and searchable skills.
2. Allocation planning: assign a member to a workspace project with weekly hours and start/end dates.
3. Forecasting: weekly capacity, allocated hours, remaining hours and utilisation for a 1–12 week horizon.
4. Workload signals: flag members above 100% capacity and highlight teams approaching 90%.
5. Workspace UI: live KPI cards, weekly forecast, searchable/filterable roster, profile editor, allocation workflow and allocation list.
6. Governance: organization-scoped access, OWNER/ADMIN/MANAGER write permissions, audit events for profile and allocation changes.
7. Documentation and roadmap update.

## Rules and semantics
- Members without a saved profile default to 40 hours/week; the UI clearly marks this as a default.
- Allocation hours represent recurring planned hours per week during the inclusive start/end date range.
- A week is considered allocated when the allocation overlaps any day in that Monday–Sunday UTC week; partial-week allocations are not prorated.
- Over-allocation is a signal, not a hard validation failure. Managers can model pressure and resolve it by adjusting assignments.
- Utilisation is allocated weekly hours divided by configured weekly capacity. Team rollups include active users only.
- Workspace members can read capacity; only OWNER, ADMIN and MANAGER can change profiles and allocations.
- Deleting a membership or project cascades its associated capacity profile/allocations.

## Acceptance criteria
- [x] Read live workspace roster and project portfolio.
- [x] Configure capacity, title and skills per member.
- [x] Create, update and remove date-bounded project allocations.
- [x] Forecast up to 12 weeks and calculate member/team utilisation.
- [x] Surface over-allocated people and team-level weekly pressure.
- [x] Audit profile and allocation changes.
- [x] Dedicated Angular page and navigation route.
- [x] Add Prisma migration and update roadmap/README.
- [ ] Run Prisma generation, migrations, API/UI builds and tests in a verification pass.

## Deferred
PTO and public holiday calendars, sprint-specific planning, approvals, allocation recommendations, external HRMS import and cost-rate forecasting.
