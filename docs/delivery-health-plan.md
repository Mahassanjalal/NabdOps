# Delivery Health & Blocker Intelligence — implementation plan

**Branch:** `feat/delivery-health-blocker-intelligence`  
**Status:** Feature implementation completed; build, migration and runtime verification intentionally deferred.

## Goal
Turn imported Jira/Azure DevOps work items and project baselines into an organization-scoped view of delivery confidence, blockers, overdue work, dependencies and tracked escalations.

## Milestones
1. **Portfolio health aggregation** — project-level work-item matching by external project key; open, blocked, overdue and ageing counts; portfolio rollups. Complete.
2. **Transparent confidence scoring** — explainable heuristic with visible score and health band; penalties for blockers, overdue work, ageing blockers and blocked upstream dependencies. Complete.
3. **Blocker and overdue work queues** — source links, assignee, status, due date and observed age. Complete.
4. **Dependency mapping** — tenant-scoped predecessor/successor links and downstream risk propagation. Complete.
5. **Escalation workflow** — create, assign, acknowledge, progress and resolve; audit trail. Complete.
6. **Angular delivery health screen** — live metrics, project health table, blocker and overdue queues, dependency manager and escalation workflow. Complete.
7. **Documentation and roadmap** — scoring definitions, matching rules, migration and follow-on work. Complete.

## Scoring and interpretation
- Score starts at 100 for each project.
- Each detected blocker subtracts 18; each overdue item subtracts 10; each blocker observed in Signeva for at least five days subtracts another 8; each blocked predecessor subtracts 12.
- Score is clamped to 0–100. 80–100 is On track, 60–79 At risk, below 60 Off track.
- A work item is blocked when its source status contains a recognized blocked/waiting phrase. It is overdue when its due date is in the past and its status is not completed/resolved/closed/cancelled.
- Ageing is measured from `importedAt` (first observed by Signeva), not the provider's last-updated timestamp.
- Project matching currently uses exact, case-insensitive equality between imported `projectKey` and Signeva project `key`. Unmatched records remain visible in portfolio blocker/overdue queues but do not affect a project score.

## Security and operations
- All reads require organization membership. Escalation/dependency writes require OWNER/ADMIN/MANAGER.
- Every escalation mutation is audit logged.
- Dependency records are organization-scoped and both endpoints are validated against that organization.
- The score is a deterministic heuristic, not an ML prediction or guarantee. It is shown with its calculation assumptions.

## Follow-on
- Configurable status mapping and project-key mapping for Jira/Azure DevOps.
- Persist historical score snapshots for confidence trends.
- SLA policies, escalation notifications, configurable thresholds and approval workflows.
- Dependency cycle detection and richer work-item-level dependencies.
- Scheduled sync, incremental cursors and webhook intake from providers.

## Verification
No tests, build, Prisma generation or migration application were run in this iteration, per implementation preference. Review before applying the migration or deploying.
