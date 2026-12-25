-- Production hardening: idempotency keys, distributed job leases, additional query indexes.
CREATE TABLE IF NOT EXISTS "IdempotencyKey" (
    "id" TEXT NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'IN_PROGRESS',
    "responseStatus" INTEGER,
    "responseBody" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "IdempotencyKey_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "IdempotencyKey_scopeKey_key" ON "IdempotencyKey"("scopeKey");
CREATE INDEX IF NOT EXISTS "IdempotencyKey_expiresAt_idx" ON "IdempotencyKey"("expiresAt");

CREATE TABLE IF NOT EXISTS "JobLock" (
    "key" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "lockedUntil" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "JobLock_pkey" PRIMARY KEY ("key")
);
CREATE INDEX IF NOT EXISTS "JobLock_lockedUntil_idx" ON "JobLock"("lockedUntil");

CREATE INDEX IF NOT EXISTS "Project_organizationId_updatedAt_idx" ON "Project"("organizationId", "updatedAt");
CREATE INDEX IF NOT EXISTS "ExternalWorkItem_organizationId_connectionId_sourceUpdatedAt_idx" ON "ExternalWorkItem"("organizationId", "connectionId", "sourceUpdatedAt");
CREATE INDEX IF NOT EXISTS "PortfolioEscalation_organizationId_createdAt_idx" ON "PortfolioEscalation"("organizationId", "createdAt");
CREATE INDEX IF NOT EXISTS "RiskMitigation_organizationId_createdAt_idx" ON "RiskMitigation"("organizationId", "createdAt");
