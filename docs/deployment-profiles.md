# Deployment profiles

Signeva uses environment variables for deployment configuration. Pick one profile below, then set its values in the API host. Apply database migrations with `pnpm --filter @signeva/api prisma:migrate:deploy` before starting a new release.

## Development
- `NODE_ENV=development`
- `DATABASE_URL` points to a local PostgreSQL database.
- `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` are strong random values.
- `INTEGRATION_ENCRYPTION_KEY` is 64 hex characters (`openssl rand -hex 32`).
- `API_PUBLIC_URL=http://localhost:3000`
- `APP_PUBLIC_URL=http://localhost:4200`
- `AI_API_KEY` is optional. Without it the assistant uses the local grounded engine.
- Run `pnpm --filter @signeva/api prisma:migrate` for development migrations.

## Staging
- `NODE_ENV=production` with staging secrets and a staging database.
- Set `API_PUBLIC_URL` and `APP_PUBLIC_URL` to the staging HTTPS hosts.
- Configure the OIDC provider redirect URI as `API_PUBLIC_URL/api/auth/sso/callback`.
- Set `AI_API_KEY`, `AI_BASE_URL` and `AI_MODEL` if the assistant should use an external model.
- Run `prisma:migrate:deploy` and smoke test `/api/health`, login, SSO start and an assistant question.
- Use separate staging OIDC and AI provider keys from production.

## Production
- `NODE_ENV=production` with production secrets stored in a secret manager, never in source files.
- Use a managed PostgreSQL database with backups and TLS.
- Terminate TLS at the proxy and serve the Angular build from a static host.
- Set `API_PUBLIC_URL` and `APP_PUBLIC_URL` to the public HTTPS URLs, with no trailing slash.
- Rotate `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` and `INTEGRATION_ENCRYPTION_KEY` through a planned rotation. Changing the encryption key invalidates stored integration and SSO secrets.
- Configure OIDC redirect URI as `API_PUBLIC_URL/api/auth/sso/callback`.
- Restrict CORS and proxy only `/api` to the API host.
- Run `prisma:migrate:deploy` once per release before routing traffic.
- Verify `/api/health` from the load balancer and watch API logs for failed sync, SSO and assistant-provider calls.
- Export audit events regularly through Organization settings or the audit API.

## Required variables
| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `JWT_ACCESS_SECRET` | Yes | Access token signing secret |
| `JWT_REFRESH_SECRET` | Yes | Refresh token signing secret |
| `INTEGRATION_ENCRYPTION_KEY` | Yes | AES-256-GCM key for integration and SSO secrets |
| `API_PORT` | No | API listen port (default 3000) |
| `API_PUBLIC_URL` | Yes for SSO | Public API base URL |
| `APP_PUBLIC_URL` | Yes for SSO | Public web base URL |
| `AI_API_KEY` | No | OpenAI-compatible provider key |
| `AI_BASE_URL` | No | Provider base URL |
| `AI_MODEL` | No | Model name |
| `EMAIL_API_KEY` | No | Resend-style email provider key |
| `EMAIL_API_BASE_URL` | No | Email provider base URL (default `https://api.resend.com`) |
| `EMAIL_FROM` | No | Sender address for invitations and reports |
| `DISABLE_SCHEDULER` | No | Set `true` to disable the in-process schedule runner |

## Database migrations
- `apps/api/prisma/migrations/20261224180000_ai_assistant` adds `AssistantAction`.
- `apps/api/prisma/migrations/20261224190000_enterprise_readiness` adds tenant domain and SSO fields to `Organization`.
- `apps/api/prisma/migrations/20261224200000_report_schedule_runs` adds scheduled report run history.
