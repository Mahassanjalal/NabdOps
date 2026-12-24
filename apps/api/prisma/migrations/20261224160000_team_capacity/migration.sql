CREATE TABLE "TeamCapacityProfile" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "membershipId" TEXT NOT NULL,
  "weeklyCapacityHours" DOUBLE PRECISION NOT NULL DEFAULT 40,
  "title" TEXT,
  "skills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TeamCapacityProfile_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "CapacityAllocation" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "membershipId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "weeklyHours" DOUBLE PRECISION NOT NULL,
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3) NOT NULL,
  "notes" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CapacityAllocation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TeamCapacityProfile_membershipId_key" ON "TeamCapacityProfile"("membershipId");
CREATE INDEX "TeamCapacityProfile_organizationId_idx" ON "TeamCapacityProfile"("organizationId");
CREATE INDEX "CapacityAllocation_organizationId_startDate_endDate_idx" ON "CapacityAllocation"("organizationId","startDate","endDate");
CREATE INDEX "CapacityAllocation_membershipId_startDate_endDate_idx" ON "CapacityAllocation"("membershipId","startDate","endDate");
CREATE INDEX "CapacityAllocation_projectId_idx" ON "CapacityAllocation"("projectId");
ALTER TABLE "TeamCapacityProfile" ADD CONSTRAINT "TeamCapacityProfile_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TeamCapacityProfile" ADD CONSTRAINT "TeamCapacityProfile_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CapacityAllocation" ADD CONSTRAINT "CapacityAllocation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CapacityAllocation" ADD CONSTRAINT "CapacityAllocation_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CapacityAllocation" ADD CONSTRAINT "CapacityAllocation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
