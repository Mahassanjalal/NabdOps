# NabdOps roadmap

NabdOps is an intelligence layer over existing delivery systems, not a replacement for Jira, Azure DevOps, HRMS, or ERP.

## Delivery sequence
1. Platform foundation and authentication — merged.
2. Organization and RBAC — implemented: multi-workspace membership, role-scoped API permissions, invitation acceptance page, email delivery, pending invitation list/revoke, audit events viewer/export, onboarding, team and organization screens.
3. Projects and delivery baseline — implemented: organization-scoped project portfolio, ownership, priorities, dates, status, milestone management, and milestone-derived progress. Follow-on: richer project plans and baselines.
4. Integration hub — implemented: Jira Cloud, Azure DevOps, GitHub Issues and Linear connections, encrypted secret storage, connection verification, full and incremental sync, configurable scheduled sync interval, field mapping, Jira/Azure DevOps OAuth, normalized work-item ingestion, sync history, project auto-creation from unmatched items, and connection management UI. Follow-on: webhooks.
5. Delivery health and blocker intelligence — implemented: live portfolio rollups, explainable project risk drivers with evidence, confidence and daily trend, configurable data-freshness thresholds with report blocking, tunable anomaly feed with snoozes, blocker ageing, overdue work queues, project dependencies with cycle detection, escalation workflow, risk mitigations and audit events.
6. Team capacity and workload — implemented: member capacity profiles, skills/title metadata, date-bounded project allocations, weekly forecast, utilisation and over-allocation signals, PTO and public holiday calendars, sprint commitments, what-if scenarios (structured and plain-language), workload balancing suggestions and allocation approvals.
7. Executive dashboard and reports — implemented: live executive rollup, live workspace overview, saved views, scheduled report execution with run history, stale-data guard and optional email delivery, CSV export, evidence-linked status drafts, stakeholder share links, PDF report snapshots with charts, and dedicated Reports screen. Follow-on: custom date ranges and external worker scheduling.
8. Evidence-backed, permission-aware AI assistant — implemented: live workspace evidence engine, cited answers, optional OpenAI-compatible provider, approval-gated action proposals (escalations and project status) with undo, audit events, persisted conversation history, a golden-question evaluation suite, and dedicated assistant screen.
9. Arabic/English and enterprise readiness — implemented: language switch with RTL layout, translated shell and all core screens, allowed invitation email domains, OIDC and SAML 2.0 SSO configuration and sign-in, audit JSON/CSV export and viewer, deployment profiles, and organization security settings UI. Follow-on: DNS domain verification, live identity-provider verification and SCIM.

## Current data boundaries
- Project-to-work-item matching is fuzzy (project key or name containment, case and punctuation insensitive). Unmatched provider project keys can be turned into PLANNING projects from the integrations screen.
- Unmatched provider records remain visible in blocker/overdue queues but are not assigned to a project score.
- Confidence is a transparent rule-based heuristic, not a predictive model.
- Ageing starts when NabdOps first observes/imports a work item.
