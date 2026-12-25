# Expansion priorities — implementation notes

**Branch:** `feat/expansion-priorities` (based on `main` after PR #19)
**Scope:** High, then Medium, then Low priority gaps from the gap analysis and market scan.

## High priority

### 1. Explainable risk score
- Each project now returns named risk drivers with evidence and impact: open blockers, overdue work, ageing blockers, blocked predecessor projects, blocker ratio, **schedule trajectory** (target date passed or within 7 days, overdue milestones) and **capacity pressure** (team over 100% utilisation or one project holding more than 40% of team capacity).
- Every project returns a **confidence** value with reasons (linked work items, fresh source, milestones, target date, owner).
- Every project returns a **trend** (score change against the previous stored daily snapshot, up to 30 days back). Daily snapshots are stored in `ProjectHealthSnapshot` when the delivery health view is loaded.
- UI: the delivery health project table shows drivers and evidence, confidence % and the trend delta.

### 2. Evidence freshness indicators and report guard
- Freshness threshold is configurable per workspace (`Organization.staleDataHours`, default 24).
- Delivery health and report payloads include `dataFreshness` (`thresholdHours`, `newestSyncAt`, `staleSources`, `staleCount`).
- PDF snapshots and scheduled report runs are blocked with a clear message when any connected source is stale. PDF snapshots can be created anyway with `force: true`; the reports screen has an "Include stale data" checkbox and shows a freshness warning.
- UI: freshness banner uses the workspace threshold.

### 3. PTO and public holiday calendars
- New `PublicHoliday` model, scoped per workspace, with optional region code.
- Capacity forecast and sprint capacity now subtract unavailable **workdays** (PTO plus public holidays) at `weeklyCapacity / 5` per day. Overlapping entries count once. Weekend days are never subtracted.
- Built-in fixed-date presets for `SA`, `AE`, `EG`, `GB`, `US`, `JO` (import by region and year). Moving or religious dates must be added manually.
- Routes: `GET/POST capacity/holidays`, `DELETE capacity/holidays/:id`, `POST capacity/holidays/import`.
- UI: public holidays section in the capacity screen with add, import and remove.

### 4. Scheduled and incremental sync
- `IntegrationConnection.syncIntervalMinutes` (15–1440, default 60) controls the built-in scheduler (disable with `DISABLE_SCHEDULER=true`).
- After the first full sync, later syncs request only changes since `lastSyncAt` (Jira `updated >=`, Azure DevOps `[System.ChangedDate] >`, GitHub `since`, Linear `updatedAt gte`). Sync runs store `mode` (`FULL` or `INCREMENTAL`).
- Route: `PATCH integrations/:id` updates the interval.
- UI: sync schedule panel on the integrations screen.

## Medium priority

### 5. Portfolio anomaly feed — tuning and snoozes
- Workspace thresholds (`Organization.anomalyThresholds`): blocker spike, overdue surge, ageing blockers, high severity.
- Snooze an anomaly key for 1–90 days (`AnomalySnooze`). Snoozed anomalies are hidden until they expire and can be restored early.
- Routes: `GET/PATCH delivery-health/anomaly-settings`, `POST delivery-health/anomalies/snooze`, `DELETE delivery-health/anomalies/snoozes/:id`.
- UI: threshold editor, snooze buttons and active snooze list in the anomaly feed.

### 6. Capacity what-if question
- `POST capacity/what-if/ask` accepts plain text such as "What if the team loses 20% capacity next week?" or "What if Layla takes 2 days off?" and maps it to the existing what-if scenario engine.
- Returns the interpreted inputs, a plain-language explanation and the scenario result.
- UI: question box in the what-if panel.

### 7. Workload balancing suggestions
- Already implemented before this branch (`GET capacity/balancing`); no change needed.

### 8. OAuth and field mapping
- Field mapping per connection (`fieldMapping` JSON) overrides status, priority, assignee and due-date source field names for Jira and Azure DevOps. Sync reads the mapped fields.
- Jira Cloud (3LO) and Azure DevOps OAuth start + callback routes:
  - `POST organizations/:orgId/integrations/oauth/:provider/start` (authenticated) returns the provider URL.
  - `GET api/integrations/oauth/callback` exchanges the code, creates a connected integration and redirects back to the integrations screen.
  - OAuth credentials are stored encrypted; access tokens refresh automatically when expired.
- Required environment variables: `JIRA_OAUTH_CLIENT_ID`, `JIRA_OAUTH_CLIENT_SECRET`, `AZURE_DEVOPS_CLIENT_ID`, `AZURE_DEVOPS_CLIENT_SECRET`.
- Database token credentials stay supported.
- UI: "Reconnect with OAuth" on Jira/Azure cards and the Sync schedule and field mapping panel.

### 9. SAML 2.0 SSO
- Workspace SSO settings now support `OIDC` or `SAML`.
- SAML fields: IdP sign-in URL, IdP issuer/entity ID and IdP X.509 signing certificate.
- Routes: `GET auth/sso/:slug/start` (returns redirect URL), `GET auth/saml/:slug/metadata` (SP metadata), `POST auth/saml/:slug/acs` (HTTP-POST assertion consumer). Only a signed assertion can supply the user identity. The response must contain exactly one assertion, signed with an enveloped XML signature that references that assertion ID. Digest, RSA signature, issuer, audience, time window and transforms are verified. Each assertion ID is stored in `SamlUsedAssertion` until its expiry, and a replayed assertion is rejected.
- UI: protocol selector and SAML fields in the organization SSO form.

## Low priority

### 10. More providers
- New providers: `GITHUB_ISSUES` (issues assigned to the token owner, across repositories) and `LINEAR` (GraphQL issues).
- Both use the existing encrypted credential store and the same sync/test/work-item screens.

### 11. Project auto-matching
- Matching is fuzzy (key or name containment, case and punctuation insensitive) and now exposed as `POST integrations/auto-create-projects`, which creates `PLANNING` projects for unmatched work-item project keys.
- UI: "Create projects from unmatched items" button on the integrations screen.

### 12. AI action agents with undo
- New approval-gated action: `UPDATE_PROJECT_STATUS` (for example "Mark the most at-risk project as BLOCKED").
- Every executed action stores its previous state. `POST assistant/actions/:id/undo` reverts the change (project status, escalation status, or resolves an assistant-created escalation) and records an audit event.
- UI: Undo button on executed actions.

### 13. Conversation history
- Already implemented before this branch (persisted conversations and messages with UI); no change needed.

### 14. Evaluation suite
- `POST assistant/evaluate` runs eight golden questions against live workspace data and checks intent, citation presence, known citation IDs and expected evidence kinds.
- `pnpm --filter @signeva/api eval:assistant` runs the same check against a running API and exits non-zero on failure.

## Verification

Live checks against a local PostgreSQL database with seeded demo data:

- Delivery health: score, confidence, drivers (including schedule/capacity when present), freshness threshold; daily snapshot written.
- Reports: stale source blocked snapshot (400), forced snapshot succeeded (201); freshness returned by executive report.
- Anomalies: threshold update, snooze hides the anomaly, unsnooze restores it.
- Capacity: holiday reduces a 40h week to 32h (1 workday at 8h); 20h-week member would lose 4h; imports and deletes work; both natural-language what-if questions returned correct scenarios.
- Integrations: auto-create created one project from an unmatched key (then removed); interval and field mapping update validated; OAuth start returns a clear "not configured" error without credentials; GitHub and Linear connections save with fixed API base URLs and report auth errors on test (removed after test).
- Assistant: evaluation 8/8 with 100% citation rate; status action proposed, approved (project changed), undone (restored), second undo refused.
- SAML: self-signed response accepted through metadata → start → ACS → exchange; replay of the same assertion rejected; tampered response, unsigned assertion with a signed decoy element, and assertion signed by a different key rejected; test user and used assertion rows removed and SSO reset after the check.
- Builds: `nest build` and `ng build` pass.

## Known limits

- OAuth flows were not tested against live Atlassian or Azure DevOps apps (no client credentials in this environment); only configuration checks and URL construction were verified.
- GitHub Issues and Linear sync were not tested with live tokens.
- SAML was tested with a self-signed assertion generated for the test, not against a live identity provider. HTTP-Redirect and HTTP-POST bindings are implemented; artifact binding and encrypted assertions are not.
- Holiday presets include fixed-date national holidays only.
- Anomaly detection is rule-based with workspace thresholds; it does not compare against historical baselines beyond the health trend snapshots.
- UI changes compiled but were not visually reviewed in this pass.
