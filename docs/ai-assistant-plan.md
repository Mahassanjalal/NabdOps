# Evidence-backed, Permission-aware AI Assistant — implementation plan

**Branch:** `feat/ai-assistant-enterprise-readiness`
**Status:** Implemented; build verified. Runtime checks need a PostgreSQL database and, for external answers, a provider API key.

## Goal
Let workspace members ask delivery questions and get answers grounded only in live, organization-scoped evidence, with visible source citations. Suggested write actions never run directly; they wait for approval by an owner, admin or manager.

## Milestones
1. **Grounded evidence builder** — builds evidence records from live projects, milestones, imported work items, blockers, overdue work, capacity, escalations and risks. Each evidence item has a stable id, kind, title and detail. Complete.
2. **Permission-aware access** — every request checks workspace membership. Reads follow membership. Action proposals and approvals require OWNER/ADMIN/MANAGER. Members without write permission get a clear permission note. Complete.
3. **Optional provider integration** — when `AI_API_KEY` is set, questions are sent to an OpenAI-compatible chat completions endpoint with only the evidence context. The answer must cite evidence ids. Without a key, or on provider failure, the local grounded engine answers instead. Complete.
4. **Action approval workflow** — the assistant can propose creating or resolving an escalation. The proposal is stored as `PENDING` in `AssistantAction`. Approve executes it through the delivery health service and writes audit events. Reject closes it with an audit event. Complete.
5. **Assistant API** — suggestions, ask, actions, approve and reject routes under `/api/organizations/:orgId/assistant`. Complete.
6. **Angular assistant screen** — question box, suggested questions, answer history, citation cards with source links, pending action cards and the action approval queue. Complete.
7. **Documentation** — plan, roadmap, README and environment variables. Complete.

## API
- `GET /api/organizations/:orgId/assistant/suggestions` — suggested questions, role and provider status.
- `POST /api/organizations/:orgId/assistant/ask` — `{ question }` → grounded answer, citations, proposed action and permission info.
- `GET /api/organizations/:orgId/assistant/actions` — recent assistant actions.
- `POST /api/organizations/:orgId/assistant/actions/:id/approve` — execute a pending action (OWNER/ADMIN/MANAGER).
- `POST /api/organizations/:orgId/assistant/actions/:id/reject` — reject a pending action (OWNER/ADMIN/MANAGER).

## Safety rules
- The assistant answers only from evidence built from the caller's workspace membership. It never cross-reads another workspace.
- The external provider receives only the workspace evidence text and the question, never credentials or secrets.
- The assistant never executes a write action directly. It stores a proposal; a permitted user must approve it.
- Cited evidence ids refer to live records shown in the UI with their labels and details.
- Escalation proposals use existing delivery-health validation and audit logging.

## Provider configuration
- `AI_API_KEY` — API key for an OpenAI-compatible provider. Optional.
- `AI_BASE_URL` — base URL, default `https://api.openai.com/v1`.
- `AI_MODEL` — model name, default `gpt-4o-mini`.

## Follow-on
- More approved action types such as allocation changes and dependency creation.
- Conversation history persistence and feedback ratings.
- Streaming answers and Arabic-native provider prompts.
- Evaluation suite for grounded-answer quality.
