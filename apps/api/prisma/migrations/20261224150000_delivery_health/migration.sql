CREATE TABLE "PortfolioEscalation" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "projectName" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "createdById" TEXT NOT NULL,
  "assignedTo" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "resolvedAt" TIMESTAMP(3),
  CONSTRAINT "PortfolioEscalation_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ProjectDependency" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "predecessorProjectId" TEXT NOT NULL,
  "successorProjectId" TEXT NOT NULL,
  "description" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProjectDependency_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PortfolioEscalation_organizationId_status_idx" ON "PortfolioEscalation"("organizationId","status");
CREATE INDEX "PortfolioEscalation_projectId_createdAt_idx" ON "PortfolioEscalation"("projectId","createdAt");
CREATE INDEX "ProjectDependency_organizationId_idx" ON "ProjectDependency"("organizationId");
CREATE UNIQUE INDEX "ProjectDependency_organizationId_predecessorProjectId_successorProjectId_key" ON "ProjectDependency"("organizationId","predecessorProjectId","successorProjectId");
