CREATE TABLE "SavedReportView" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "reportType" TEXT NOT NULL DEFAULT 'PORTFOLIO',
  "filters" JSONB,
  "isShared" BOOLEAN NOT NULL DEFAULT true,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SavedReportView_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ReportSchedule" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "reportType" TEXT NOT NULL DEFAULT 'PORTFOLIO',
  "frequency" TEXT NOT NULL DEFAULT 'WEEKLY',
  "recipients" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "filters" JSONB,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "nextRunAt" TIMESTAMP(3) NOT NULL,
  "lastRunAt" TIMESTAMP(3),
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ReportSchedule_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SavedReportView_organizationId_name_key" ON "SavedReportView"("organizationId", "name");
CREATE INDEX "SavedReportView_organizationId_reportType_idx" ON "SavedReportView"("organizationId", "reportType");
CREATE INDEX "ReportSchedule_organizationId_enabled_idx" ON "ReportSchedule"("organizationId", "enabled");
ALTER TABLE "SavedReportView" ADD CONSTRAINT "SavedReportView_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReportSchedule" ADD CONSTRAINT "ReportSchedule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
