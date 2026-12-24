CREATE TABLE "AssistantAction" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "requestedById" TEXT NOT NULL,
  "actionType" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "payload" JSONB,
  "evidenceIds" JSONB,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "result" JSONB,
  "decidedById" TEXT,
  "decidedAt" TIMESTAMP(3),
  "executedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AssistantAction_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AssistantAction_organizationId_status_idx" ON "AssistantAction"("organizationId", "status");
CREATE INDEX "AssistantAction_organizationId_createdAt_idx" ON "AssistantAction"("organizationId", "createdAt");
ALTER TABLE "AssistantAction" ADD CONSTRAINT "AssistantAction_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
