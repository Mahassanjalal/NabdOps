ALTER TABLE "Organization" ADD COLUMN "allowedEmailDomains" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Organization" ADD COLUMN "ssoEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Organization" ADD COLUMN "ssoProvider" TEXT;
ALTER TABLE "Organization" ADD COLUMN "ssoIssuerUrl" TEXT;
ALTER TABLE "Organization" ADD COLUMN "ssoClientId" TEXT;
ALTER TABLE "Organization" ADD COLUMN "ssoClientSecretEncrypted" TEXT;
ALTER TABLE "Organization" ADD COLUMN "ssoClientSecretHint" TEXT;
