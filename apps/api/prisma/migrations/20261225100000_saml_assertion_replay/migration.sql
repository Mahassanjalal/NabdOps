CREATE TABLE "SamlUsedAssertion" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "assertionId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SamlUsedAssertion_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SamlUsedAssertion_organizationId_assertionId_key" ON "SamlUsedAssertion"("organizationId", "assertionId");
CREATE INDEX "SamlUsedAssertion_expiresAt_idx" ON "SamlUsedAssertion"("expiresAt");
ALTER TABLE "SamlUsedAssertion" ADD CONSTRAINT "SamlUsedAssertion_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
