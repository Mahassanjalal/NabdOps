# Organization and access management

Signeva workspaces are tenant boundaries. A user can belong to multiple organizations through Membership; role assignments are organization-scoped.

## Roles
- **OWNER** — full workspace control and ownership.
- **ADMIN** — organization profile and member administration; cannot change or remove another administrator or the owner.
- **MANAGER** — can view members and issue invitations.
- **ANALYST** — read-only workspace member access.
- **MEMBER** — standard workspace member access.

## API
- `GET /api/organizations` — list the signed-in user's workspaces.
- `POST /api/organizations` — create a workspace; creator becomes OWNER.
- `PATCH /api/organizations/:id` — update workspace profile (OWNER/ADMIN).
- `GET /api/organizations/:id/members` — list members.
- `POST /api/organizations/:id/invitations` — create a seven-day invitation token.
- `POST /api/organizations/invitations/:token/accept` — accept an invitation for the matching signed-in email.
- `PATCH /api/organizations/:id/members/:membershipId` — update a member role (OWNER/ADMIN).
- `DELETE /api/organizations/:id/members/:membershipId` — remove a member (OWNER/ADMIN).

All organization routes require a JWT bearer token and verify membership in the requested organization. Organization changes write audit events. Invitation delivery is not wired to email yet; the API returns a token for an administrator to distribute.

Registration creates a personal workspace and OWNER membership. Existing users should create a workspace from the workspace switcher if their organization list is empty.

Apply the migration with `pnpm --filter @signeva/api prisma:migrate` in development; use `prisma migrate deploy` in deployment pipelines.