# NabdOps feature expansion plan

**Status:** Draft plan for review. Built from a fresh read of the NabdOps codebase and a 2026 market scan of Jira, Azure DevOps, Linear, Asana, monday.com, ClickUp, Smartsheet, Wrike, Planview, Targetprocess, Shortcut and others.

**Goal:** Move NabdOps from "live dashboards over delivery data" to "explainable delivery intelligence" that larger tools do not offer in one place at a mid-market price.

---

## 1. Where NabdOps is today

Already implemented (see `docs/roadmap.md` and `docs/completion-pass.md`):

- Multi-workspace auth, RBAC, invitations with email, audit events.
- Projects with milestones and milestone-derived progress.
- Jira Cloud and Azure DevOps connections: encrypted credentials, verification, manual sync, normalized work items, sync history.
- Delivery health: transparent confidence heuristic, blocker ageing, overdue queue, dependencies with cycle detection, escalation workflow.
- Team capacity: profiles, skills, date-bounded allocations, weekly forecast, utilisation, over-allocation.
- Executive reports: live rollups, saved views, scheduled runs with history and optional email, CSV export.
- Permission-aware AI assistant with cited evidence and approval-gated escalation actions.
- Arabic/English with RTL, OIDC SSO, tenant controls, audit export.

Open follow-ons already listed in the roadmap:

- Integration scheduled/incremental sync, webhooks, OAuth, field mapping.
- Capacity PTO/holidays, sprint commitments, workload balancing, allocation approvals.
- PDF snapshots, custom date ranges, external worker scheduling.
- SAML, DNS domain verification, live IdP verification.
- More assistant action types, conversation history, evaluation suite.
- Richer project plans and baselines.

---

## 2. What the market does well (and where gaps remain)

From the market scan:

- Jira Plans, Azure DevOps and Linear cover hierarchy, dependencies, scenario modeling and cycle capacity.
- Asana, monday.com, Smartsheet and Wrike push AI risk insights, portfolio health dashboards, resource heatmaps and automated status updates.
- Planview and Targetprocess lead on enterprise portfolio health, scenario planning, natural-language portfolio queries and governed AI agents.
- Several vendors reserve SSO, advanced planning or resource management for higher or custom-priced tiers.

Shared gaps we can exploit:

1. Risk labels are often opaque. Few tools show *why* something is flagged with evidence and confidence.
2. Capacity tools show load, but not forward-looking conflict detection across tools and skills.
3. Status reporting still needs manual chasing; AI summaries exist but are not consistently evidence-linked.
4. AI agents exist, but governance (permissions, audit, approval, undo) varies and is rarely transparent.
5. Mid-market buyers face unclear pricing for SSO and portfolio features.

---

## 3. Product thesis for the next phase

NabdOps should become the **explainable delivery intelligence layer**: it reads from Jira, Azure DevOps and other systems, computes delivery health and capacity risk with visible drivers, drafts executive updates that cite source records, and proposes governed actions that humans approve.

Three rules:

1. Every number shows its evidence and freshness.
2. Every AI claim links to source records and respects permissions.
3. Every proposed action is approval-gated and auditable.

---

## 4. Feature waves

### Wave 1 — Trust and explainability (highest value, lowest risk)

1. **Explainable delivery-risk score.**
   - Replace the opaque confidence % with a score plus named drivers: schedule trajectory, blocked work, dependency exposure, overdue count, scope change, capacity pressure.
   - Show evidence list per driver (which work items, which dependencies).
   - Show confidence and trend (7/30 day).
   - Add a "why is this at risk?" panel on project and portfolio views.
   - Files: `delivery-health` module, reports executive rollup, web health page.

2. **Evidence freshness indicators.**
   - Show last sync time and data age on every health/report widget.
   - Mark stale data (>24h) with a warning badge.
   - Block report generation when critical sources are stale beyond threshold (configurable).

3. **Portfolio anomaly feed.**
   - Detect sudden changes: spike in blocked items, slipping milestones, rising overdue count, over-capacity shifts, repeated status deterioration.
   - Tunable thresholds per workspace.
   - Snooze/suppress known exceptions.

4. **Risk-to-action tracking.**
   - Each raised risk gets an owner, mitigation, due date, and outcome.
   - Track whether alerts were useful (feedback) to calibrate thresholds.

### Wave 2 — Capacity intelligence

5. **PTO and holiday calendars.**
   - Member time-off entries, public holiday calendars by region.
   - Adjust effective capacity in forecasts.

6. **Sprint-specific commitments.**
   - Map allocations to sprints/iterations from Jira/Azure DevOps.
   - Compare committed vs. available per sprint.

7. **Capacity what-if assistant.**
   - Natural language: "What slips if team X loses 20% capacity?"
   - Model scenarios across skills, availability, priorities, dependencies.
   - Show trade-offs before applying changes.

8. **Workload balancing suggestions.**
   - Recommend reassignments when members are over capacity.
   - Respect skills and current assignments.

9. **Allocation approvals.**
   - Manager approval flow for allocation changes.
   - Audit trail.

### Wave 3 — Reporting and communication

10. **Evidence-linked status drafts.**
    - Generate weekly project and executive summaries from recent events.
    - Link every claim to source records.
    - Owner edits and approves before sending.

11. **PDF snapshots.**
    - Export reports as PDF with charts.

12. **Custom date ranges and filters.**
    - User-defined periods for all reports.

13. **External worker scheduling.**
    - Disable in-process scheduler; support external cron/worker.

14. **Stakeholder views.**
    - Read-only shareable report links with expiry.

### Wave 4 — Integration maturity

15. **Scheduled and incremental sync.**
    - Cron-based sync per connection.
    - Incremental (changed since) instead of full.

16. **Webhooks.**
    - Receive provider events for near-real-time updates.

17. **OAuth for Jira/Azure DevOps.**
    - Replace manual tokens with OAuth flows.

18. **Field mapping.**
    - Map provider fields to NabdOps fields (status, priority, assignee).

19. **More providers.**
    - Linear, GitHub Issues, GitLab, Trello (prioritize by demand).

20. **Project-to-work-item auto-matching.**
    - Fuzzy match by name/key instead of exact key only.

### Wave 5 — AI and automation

21. **Ask-the-portfolio interface.**
    - Natural language questions over workspace data.
    - Permission-aware answers with source records.
    - Follow-up queries.

22. **Human-approved action agents.**
    - On detected risk, propose actions: request owner update, flag dependency, draft escalation, suggest reassignment.
    - Approval-gated with audit log and undo.

23. **Conversation history.**
    - Persist assistant conversations per user/workspace.

24. **Evaluation suite.**
    - Golden questions with expected citations.
    - Regression tests for assistant quality.

25. **More action types.**
    - Create escalation, update project status, reassign capacity.

### Wave 6 — Enterprise readiness

26. **SAML SSO.**
27. **DNS domain verification.**
28. **Live IdP verification and testing.**
29. **SCIM provisioning.**
30. **Advanced audit: retention, filtering, export formats.**
31. **Role customization and custom permissions.**
32. **Multi-region / data residency options.**

---

## 5. Modifications to existing features

| Existing feature | Modification |
|---|---|
| Delivery health confidence | Split into score + named drivers + evidence + trend. |
| Reports schedules | Add run history UI improvements, PDF, custom ranges. |
| Capacity forecast | Add PTO, sprints, what-if. |
| Integrations | Add scheduled sync, webhooks, OAuth, field mapping, more providers. |
| Assistant | Add conversation history, more actions, evaluation. |
| Projects | Add baselines, richer plans, auto-matching to work items. |
| Auth/SSO | Add SAML, DNS verification, SCIM. |
| UI | Add anomaly feed, risk-to-action tracking, stakeholder views. |

---

## 6. Technical enablers

- **Evidence store:** persist computed drivers and evidence references per project/report snapshot.
- **Event timeline:** store delivery events (status changes, blocker created/resolved, milestone slips) to power anomaly detection and summaries.
- **Job queue/worker:** move scheduler and sync to a worker process; support external triggers.
- **Feature flags:** gate new features per workspace/plan.
- **Metrics/telemetry:** track alert usefulness, report opens, assistant usage.
- **Caching:** cache rollups with invalidation on sync.

---

## 7. Prioritization

**Now (next 2-4 weeks):**
- Explainable risk score + evidence panel (Wave 1.1, 1.2).
- Evidence freshness indicators (Wave 1.2).
- PTO calendars (Wave 2.5).
- Scheduled/incremental sync (Wave 4.15).

**Next (1-3 months):**
- Portfolio anomaly feed (Wave 1.3).
- Capacity what-if assistant (Wave 2.7).
- Evidence-linked status drafts (Wave 3.10).
- OAuth + field mapping (Wave 4.17, 4.18).
- SAML SSO (Wave 6.26).

**Later (3-6 months):**
- Webhooks, more providers, project auto-matching.
- AI action agents, conversation history, evaluation suite.
- PDF, stakeholder views, SCIM, role customization.

---

## 8. Success metrics

- % of at-risk projects with a documented mitigation within 7 days.
- Reduction in manual status-reporting time (survey).
- Alert usefulness rating > 70%.
- Capacity forecast accuracy (committed vs. actual) improvement.
- Assistant answer citation rate 100%; zero permission leaks.
- Integration sync freshness (median age of data).

---

## 9. Open questions for review

1. Which providers to add first after Jira/Azure DevOps (Linear vs. GitHub)?
2. Should stakeholder views be public links or invite-only?
3. What is the target pricing tier for SSO and portfolio features?
4. Do we build the worker in-process first or as a separate service?
5. How much of the risk score should be configurable vs. fixed heuristic?

---

## References

- `docs/roadmap.md`
- `docs/completion-pass.md`
- `docs/delivery-health-plan.md`
- `docs/team-capacity-plan.md`
- `docs/integration-hub-plan.md`
- `docs/executive-reports-plan.md`
- `docs/ai-assistant-plan.md`
- `docs/enterprise-readiness-plan.md`
- Market scan (2026): Jira, Azure DevOps, Linear, Asana, monday.com, ClickUp, Smartsheet, Wrike, Planview, Targetprocess, Shortcut. See competitive notes in chat history.