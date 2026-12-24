# NabdOps roadmap

NabdOps is an intelligence layer over existing delivery systems, not a replacement for Jira, Azure DevOps, HRMS, or ERP.

## Delivery sequence
1. Platform foundation and authentication — merged.
2. Organization and RBAC — implemented: multi-workspace membership, role-scoped API permissions, invitation acceptance page, email delivery, pending invitation list/revoke, audit events viewer/export, onboarding, team and organization screens.
3. Projects and delivery baseline — implemented: organization-scoped project portfolio, ownership, priorities, dates, status, milestone management, and milestone-derived progress. Follow-on: richer project plans and baselines.
4. Integration hub — implemented: Jira Cloud and Azure DevOps credential connections, encrypted secret storage, connection verification, manual sync, normalized work-item ingestion, sync history, and connection management UI. Follow-on: scheduled/incremental sync, webhooks, OAuth, and field mapping.
5. Delivery health and blocker intelligence — implemented: live portfolio rollups, transparent project confidence heuristic, blocker ageing, overdue work queues, project dependencies with cycle detection, escalation workflow and audit events.
6. Team capacity and workload — implemented: member capacity profiles, skills/title metadata, date-bounded project allocations, weekly forecast, utilisation and over-allocation signals. Follow-on: PTO/holiday calendars, sprint-specific commitments, workload balancing suggestions and allocation approvals.
7. Executive dashboard and reports — implemented: live executive rollup, live workspace overview, saved views, scheduled report execution with run history and optional email delivery, CSV export, PDF report snapshots with charts, and dedicated Reports screen. Follow-on: custom date ranges and external worker scheduling.
8. Evidence-backed, permission-aware AI assistant — implemented: live workspace evidence engine, cited answers, optional OpenAI-compatible provider, escalation action proposals and approval queue, audit events, and dedicated assistant screen. Follow-on: more action types, conversation history and evaluation suite.
9. Arabic/English and enterprise readiness — implemented: language switch with RTL layout, translated shell and all core screens, allowed invitation email domains, OIDC SSO configuration and sign-in, audit JSON/CSV export and viewer, deployment profiles, and organization security settings UI. Follow-on: SAML, DNS domain verification and live identity-provider verification.

## Current data boundaries
- Project-to-work-item matching is exact, case-insensitive matching of provider project key to NabdOps project key.
- Unmatched provider records remain visible in blocker/overdue queues but are not assigned to a project score.
- Confidence is a transparent rule-based heuristic, not a predictive model.
- Ageing starts when NabdOps first observes/imports a work item.
