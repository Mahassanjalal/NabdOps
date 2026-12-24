CREATE TABLE "ReportScheduleRun" (
  "id" TEXT NOT NULL,
  "scheduleId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'RUNNING',
  "recipients" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "deliveryStatus" TEXT NOT NULL DEFAULT 'SKIPPED',
  "deliveryDetail" TEXT,
  "rowCount" INTEGER NOT NULL DEFAULT 0,
  "fileName" TEXT,
  "errorMessage" TEXT,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "ReportScheduleRun_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ReportScheduleRun_scheduleId_startedAt_idx" ON "ReportScheduleRun"("scheduleId", "startedAt");
ALTER TABLE "ReportScheduleRun" ADD CONSTRAINT "ReportScheduleRun_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "ReportSchedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
