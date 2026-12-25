-- Expansion priorities: health explainability, freshness, anomaly tuning, holidays, sync scheduling, providers, SAML.
ALTER TYPE "IntegrationProvider" ADD VALUE IF NOT EXISTS 'GITHUB_ISSUES';
ALTER TYPE "IntegrationProvider" ADD VALUE IF NOT EXISTS 'LINEAR';

ALTER TABLE "Organization"
  ADD COLUMN "staleDataHours" INTEGER NOT NULL DEFAULT 24,
  ADD COLUMN "anomalyThresholds" JSONB,
  ADD COLUMN "samlEntryPoint" TEXT,
  ADD COLUMN "samlIssuer" TEXT,
  ADD COLUMN "samlCertificate" TEXT;

ALTER TABLE "IntegrationConnection"
  ADD COLUMN "syncIntervalMinutes" INTEGER NOT NULL DEFAULT 60,
  ADD COLUMN "fieldMapping" JSONB;

ALTER TABLE "IntegrationSyncRun"
  ADD COLUMN "mode" TEXT NOT NULL DEFAULT 'FULL';

CREATE TABLE "ProjectHealthSnapshot" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "health" TEXT NOT NULL,
  "confidence" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProjectHealthSnapshot_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ProjectHealthSnapshot_projectId_createdAt_idx" ON "ProjectHealthSnapshot"("projectId", "createdAt");
CREATE INDEX "ProjectHealthSnapshot_organizationId_createdAt_idx" ON "ProjectHealthSnapshot"("organizationId", "createdAt");
ALTER TABLE "ProjectHealthSnapshot" ADD CONSTRAINT "ProjectHealthSnapshot_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProjectHealthSnapshot" ADD CONSTRAINT "ProjectHealthSnapshot_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AnomalySnooze" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "anomalyKey" TEXT NOT NULL,
  "projectId" TEXT,
  "until" TIMESTAMP(3) NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AnomalySnooze_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AnomalySnooze_organizationId_until_idx" ON "AnomalySnooze"("organizationId", "until");
ALTER TABLE "AnomalySnooze" ADD CONSTRAINT "AnomalySnooze_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "PublicHoliday" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "date" TIMESTAMP(3) NOT NULL,
  "region" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PublicHoliday_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PublicHoliday_organizationId_date_name_key" ON "PublicHoliday"("organizationId", "date", "name");
CREATE INDEX "PublicHoliday_organizationId_date_idx" ON "PublicHoliday"("organizationId", "date");
ALTER TABLE "PublicHoliday" ADD CONSTRAINT "PublicHoliday_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
