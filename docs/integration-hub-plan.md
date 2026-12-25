# Integration Hub — implementation plan

**Branch:** `feat/integration-hub-jira-azure`  
**Status:** Feature implementation completed; runtime verification intentionally deferred.

## Goal
Connect Jira Cloud and Azure DevOps as source systems, securely ingest work-item data, and expose normalized delivery activity to Signeva without replacing either provider.

## Feature milestones
1. **Tenant-aware data model** — provider connections, normalized work items, sync runs, unique source IDs, organization-scoped indexes and cascading cleanup. Complete.
2. **Secure connection lifecycle** — Jira email/API token and Azure DevOps PAT; HTTPS/provider-host validation; AES-256-GCM encryption; write-only secrets; connection test and disconnect. Complete.
3. **Provider adapters** — Jira issue search and Azure DevOps WIQL/work-item APIs; normalize project, title, description, type, status, priority, assignee, due date, source URL and source update time. Complete.
4. **Synchronization lifecycle** — idempotent upsert, run history, imported/created/updated counts, connection health and safe error summaries. Complete.
5. **Integration Hub UI** — setup forms, connection cards, health state, test/sync/disconnect actions, imported work-item search/filter and sync history. Complete.
6. **Documentation** — setup guide, required environment secret, least-privilege scopes and roadmap updates. Complete.

## Security and operations
- `INTEGRATION_ENCRYPTION_KEY` must be 64 hexadecimal characters (32 random bytes); generate with `openssl rand -hex 32`.
- Jira URLs must use an `*.atlassian.net` host. Azure DevOps URLs must use `dev.azure.com` or `*.visualstudio.com`; HTTPS is mandatory.
- Jira needs read access to projects/issues. Azure DevOps PAT needs Work Items (Read).
- Credentials are encrypted at rest and are never returned from APIs. A credential replacement is created as a new connection.
- Connection administration is restricted to OWNER/ADMIN/MANAGER; all organization members may read connection and imported work-item metadata.

## Follow-on milestones
- Scheduled and incremental sync cursors; provider webhooks and event replay.
- OAuth authorization and refresh-token lifecycle instead of manual API tokens.
- Configurable project scopes, field mapping, deletion reconciliation, and rate-limit backoff.
- Background job queue and operational dashboards for long-running sync.
- Integration-driven delivery health and capacity calculations.

## Verification
Build, Prisma generation/migration application, and provider sandbox checks are deferred per the current implementation instruction. Do not consider this production-ready until those are completed.
