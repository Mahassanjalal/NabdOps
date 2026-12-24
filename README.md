# NabdOps

AI-powered IT delivery intelligence for Saudi organizations. NabdOps is a focused management visibility layer that connects to existing delivery systems rather than replacing Jira, Azure DevOps, HRMS, ERP, or service-management tools.

## Product direction

- Delivery health, blockers, risks, and portfolio visibility
- Team capacity and workload insights
- Evidence-backed AI management assistant (later phase)
- Integration-first architecture; Jira and Azure DevOps are initial targets
- Arabic/English-ready, secure, auditable, enterprise-oriented

## Engineering approach

TypeScript monorepo using pnpm workspaces and Turborepo:

- `apps/web`: Angular standalone application with Tailwind CSS
- `apps/api`: NestJS modular REST API, Swagger/OpenAPI
- `packages/shared`: shared contracts, DTOs, enums, and API types
- Prisma ORM with PostgreSQL
- JWT access/refresh authentication, RBAC, validation, testing, Docker

## Delivery principles

Implement and verify one complete vertical module at a time. Keep feature work on a dedicated branch and use cohesive feature-level commits. Prisma models remain backend-only; the frontend consumes shared API contracts.

## Status

Repository bootstrap and product charter. Implementation starts in feature branches; see `docs/roadmap.md` for module sequencing.
