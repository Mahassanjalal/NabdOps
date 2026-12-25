# Arabic/English and Enterprise Readiness — implementation plan

**Branch:** `feat/ai-assistant-enterprise-readiness`
**Status:** Implemented; builds verified. SSO and migration need a PostgreSQL database and a real OIDC provider to verify runtime behavior.

## Goal
Make Signeva usable in Arabic and English with right-to-left layout, and add core tenant security controls: domain-restricted invitations, single sign-on, audit export and deployment profiles.

## Milestones
1. **Arabic/English language switch** — shared `I18nService` stores the language choice, switches `lang` and `dir` on the document, and translates the workspace shell, authentication screens, overview, reports, assistant, organization settings, team headings, and the core labels of Projects, Delivery Health, Team Capacity and Integrations. Complete.
2. **RTL layout** — the shell sidebar and main content mirror when the document direction is RTL. Complete.
3. **Tenant controls** — organization settings store allowed invitation email domains. Invitations to other domains are rejected. Complete.
4. **Single sign-on (SSO)** — OIDC configuration per organization with issuer URL, client ID and encrypted client secret (write-only). OIDC authorization code flow starts at `/api/auth/sso/:slug/start`, handles the provider callback, verifies the ID token signature and claims against provider JWKS, enforces allowed email domains, provisions the member, and exchanges a short-lived login code for normal access and refresh tokens. Complete.
5. **Audit export** — owners and admins can load audit events as JSON or export them as CSV. Complete.
6. **Deployment profiles** — documented development, staging and production profiles and required environment variables. Complete.
7. **Settings UI** — organization settings screen for allowed domains, SSO configuration and audit export, plus SSO sign-in on the login screen. Complete.

## API
- `GET /api/organizations/:id/sso` — read safe SSO configuration (OWNER/ADMIN).
- `PUT /api/organizations/:id/sso` — configure or enable SSO (OWNER/ADMIN).
- `DELETE /api/organizations/:id/sso` — disable SSO (OWNER/ADMIN).
- `GET /api/organizations/:id/audit-events?format=json|csv&from=&to=&action=` — audit list or CSV export (OWNER/ADMIN).
- `GET /api/auth/sso/:slug/start` — returns the provider authorization URL.
- `GET /api/auth/sso/callback` — handles the provider redirect and forwards a short-lived code to the web app.
- `POST /api/auth/sso/exchange` — exchanges the short-lived code for access and refresh tokens.

## SSO setup steps
1. Create an OIDC application with the identity provider.
2. Set the redirect URI to `API_PUBLIC_URL/api/auth/sso/callback`.
3. In Signeva Organization settings, enter the issuer URL, client ID and client secret, then enable SSO.
4. Set `API_PUBLIC_URL` and `APP_PUBLIC_URL` in the API environment.
5. Users sign in from the login page with the workspace slug shown in SSO settings.
6. Optionally set allowed invitation email domains to restrict which email domains can join.

## Security rules
- SSO client secrets are encrypted at rest with `INTEGRATION_ENCRYPTION_KEY` and never returned by APIs.
- ID tokens must be RS256-signed by a key in the provider JWKS and must match issuer, audience, expiry and nonce.
- SSO login codes are signed JWTs valid for two minutes. Access tokens are never placed in the URL.
- Allowed email domains apply to invitations and SSO sign-in.
- Audit export is limited to OWNER and ADMIN.

## Boundaries and follow-on
- Localization covers the shared shell and all core screen headings, KPIs, tables, empty states, primary actions and dialogs. Some long helper sentences and provider-specific setup notes remain in English.
- SAML is not implemented; SSO currently uses OIDC.
- Domain verification via DNS is not implemented.
- Enterprise SSO runtime behavior was not tested against a live identity provider.
