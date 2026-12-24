-- CreateTable
CREATE TABLE "StatusDraft" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "projectId" TEXT,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "evidence" JSONB,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdById" TEXT NOT NULL,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StatusDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StakeholderShareLink" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "reportType" TEXT NOT NULL DEFAULT 'PORTFOLIO',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastViewedAt" TIMESTAMP(3),
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StakeholderShareLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StatusDraft_organizationId_createdAt_idx" ON "StatusDraft"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "StatusDraft_organizationId_projectId_idx" ON "StatusDraft"("organizationId", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "StakeholderShareLink_token_key" ON "StakeholderShareLink"("token");

-- CreateIndex
CREATE INDEX "StakeholderShareLink_organizationId_createdAt_idx" ON "StakeholderShareLink"("organizationId", "createdAt");

-- AddForeignKey
ALTER TABLE "StatusDraft" ADD CONSTRAINT "StatusDraft_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StatusDraft" ADD CONSTRAINT "StatusDraft_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StatusDraft" ADD CONSTRAINT "StatusDraft_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StakeholderShareLink" ADD CONSTRAINT "StakeholderShareLink_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StakeholderShareLink" ADD CONSTRAINT "StakeholderShareLink_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
