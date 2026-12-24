# NabdOps roadmap

NabdOps is an intelligence layer over existing delivery systems, not a replacement for Jira, Azure DevOps, HRMS, or ERP.

## Delivery sequence
1. Platform foundation and authentication — initial scaffold merged.
2. Organization and RBAC — current implementation: multi-workspace membership, role-scoped API permissions, invitations, audit events, onboarding, team and organization screens.
3. Projects and delivery baseline — implemented: organization-scoped project portfolio, ownership, priorities, dates, status, milestone management, and milestone-derived progress. Next: project plans, dependency mapping, and richer delivery baselines.
4. Integration hub — implemented: Jira Cloud and Azure DevOps credential connections, encrypted secret storage, connection verification, manual sync, normalized work-item ingestion, sync history, and connection management UI. Next: scheduled/incremental sync, provider webhooks, OAuth, and field mapping.
5. Delivery health and blocker intelligence — risk rules, dependency mapping, ageing blockers, confidence trends, escalation workflow.
6. Team capacity and workload — team roster, availability, allocations, sprint capacity, over-allocation signals.
7. Executive dashboard and reports — live portfolio rollups, saved views, scheduled reports, export.
8. Evidence-backed, permission-aware AI assistant — grounded answers with source citations and action approval.
9. Arabic/English and enterprise readiness — RTL, SSO, tenant controls, audit export, deployment profiles.

Project, health, capacity, integration, and report screens currently establish the UI shell with illustrative content; live domain models and connector ingestion are subsequent slices.