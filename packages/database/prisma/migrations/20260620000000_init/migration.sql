-- Initial migration for the Open Finance test platform MVP.
-- Prisma can regenerate this file with `npm run prisma:dev -w @oftp/database` if the schema evolves.

CREATE TYPE "UserRole" AS ENUM ('ADMIN_MASTER', 'GESTOR', 'ANALISTA', 'QA');
CREATE TYPE "ActiveStatus" AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE "InstitutionStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'OBSERVATION');
CREATE TYPE "Segment" AS ENUM ('PF', 'PJ', 'BOTH');
CREATE TYPE "ModuleStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'HOMOLOGATION');
CREATE TYPE "TestType" AS ENUM ('MONITORAMENTO', 'RETESTE', 'COMUM', 'TESTE_ASSISTIDO');
CREATE TYPE "TestRequestStatus" AS ENUM ('DRAFT', 'ASSIGNED', 'IN_PROGRESS', 'SUBMITTED_FOR_VALIDATION', 'IN_VALIDATION', 'APPROVED', 'REJECTED', 'ADJUSTMENT_REQUESTED', 'REDIRECTED', 'BLOCKED', 'CANCELED');
CREATE TYPE "TestResult" AS ENUM ('OK', 'NOK', 'DCR', 'EMPTY');
CREATE TYPE "FailureStep" AS ENUM ('REDIRECT', 'LOGIN', 'CONSENT', 'PAYMENT_CONFIRMATION', 'RETURN_TO_FVP', 'BRAND_UNEXPECTED_BEHAVIOR', 'OTHER');
CREATE TYPE "Platform" AS ENUM ('ANDROID', 'IOS', 'WEB', 'OTHER');
CREATE TYPE "ReviewStatus" AS ENUM ('APPROVED', 'REJECTED', 'ADJUSTMENT_REQUESTED');
CREATE TYPE "BalanceLockStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'MANUALLY_RELEASED');

CREATE TABLE "User" ("id" TEXT NOT NULL, "name" TEXT NOT NULL, "email" TEXT NOT NULL, "passwordHash" TEXT NOT NULL, "role" "UserRole" NOT NULL, "status" "ActiveStatus" NOT NULL DEFAULT 'ACTIVE', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "User_pkey" PRIMARY KEY ("id"));
CREATE TABLE "FinancialInstitution" ("id" TEXT NOT NULL, "name" TEXT NOT NULL, "segment" "Segment" NOT NULL, "alias" TEXT NOT NULL, "authorizationServerId" TEXT NOT NULL, "status" "InstitutionStatus" NOT NULL DEFAULT 'ACTIVE', "notes" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "FinancialInstitution_pkey" PRIMARY KEY ("id"));
CREATE TABLE "QaAccount" ("id" TEXT NOT NULL, "userId" TEXT NOT NULL, "financialInstitutionId" TEXT NOT NULL, "accountType" "Segment" NOT NULL, "status" "ActiveStatus" NOT NULL DEFAULT 'ACTIVE', "canSendPix" BOOLEAN NOT NULL DEFAULT false, "canReceivePix" BOOLEAN NOT NULL DEFAULT false, "canUseForSweeping" BOOLEAN NOT NULL DEFAULT false, "canUseForPaymentTests" BOOLEAN NOT NULL DEFAULT false, "canUseForZeroBalanceTests" BOOLEAN NOT NULL DEFAULT false, "notes" TEXT, "lastConfirmedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "QaAccount_pkey" PRIMARY KEY ("id"));
CREATE TABLE "TestPlan" ("id" TEXT NOT NULL, "name" TEXT NOT NULL, "description" TEXT, "status" "ActiveStatus" NOT NULL DEFAULT 'ACTIVE', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "TestPlan_pkey" PRIMARY KEY ("id"));
CREATE TABLE "TestModule" ("id" TEXT NOT NULL, "testPlanId" TEXT NOT NULL, "name" TEXT NOT NULL, "description" TEXT, "status" "ModuleStatus" NOT NULL DEFAULT 'ACTIVE', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "TestModule_pkey" PRIMARY KEY ("id"));
CREATE TABLE "TestRule" ("id" TEXT NOT NULL, "name" TEXT NOT NULL, "description" TEXT, "requiresPositiveBalance" BOOLEAN NOT NULL DEFAULT false, "requiresZeroBalance" BOOLEAN NOT NULL DEFAULT false, "requiresBalanceEvidence" BOOLEAN NOT NULL DEFAULT false, "requiresAppVersionEvidence" BOOLEAN NOT NULL DEFAULT false, "requiresErrorMessageEvidence" BOOLEAN NOT NULL DEFAULT false, "requiresExternalSchedulingEvidence" BOOLEAN NOT NULL DEFAULT false, "requiresLogEvidence" BOOLEAN NOT NULL DEFAULT false, "blocksConflictingBalanceTests" BOOLEAN NOT NULL DEFAULT false, "blockingWindowHours" INTEGER, "allowedStatuses" "TestResult"[] DEFAULT ARRAY['OK', 'NOK', 'DCR']::"TestResult"[], "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "TestRule_pkey" PRIMARY KEY ("id"));
CREATE TABLE "TestRequest" ("id" TEXT NOT NULL, "testId" TEXT NOT NULL, "financialInstitutionId" TEXT NOT NULL, "testPlanId" TEXT NOT NULL, "testModuleId" TEXT NOT NULL, "assignedQaId" TEXT, "createdById" TEXT NOT NULL, "type" "TestType" NOT NULL, "segment" "Segment" NOT NULL, "slaDueAt" TIMESTAMP(3) NOT NULL, "status" "TestRequestStatus" NOT NULL DEFAULT 'DRAFT', "result" "TestResult" NOT NULL DEFAULT 'EMPTY', "testRuleId" TEXT NOT NULL, "notes" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "TestRequest_pkey" PRIMARY KEY ("id"));
CREATE TABLE "TestExecution" ("id" TEXT NOT NULL, "testRequestId" TEXT NOT NULL, "qaId" TEXT NOT NULL, "startedAt" TIMESTAMP(3), "finishedAt" TIMESTAMP(3), "result" "TestResult" NOT NULL, "failureStep" "FailureStep", "appVersion" TEXT, "attempts" INTEGER NOT NULL DEFAULT 1, "platform" "Platform" NOT NULL DEFAULT 'OTHER', "qaAnalysisText" TEXT, "generatedEvidenceName" TEXT, "evidenceLink" TEXT, "submittedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "TestExecution_pkey" PRIMARY KEY ("id"));
CREATE TABLE "EvidenceFile" ("id" TEXT NOT NULL, "testExecutionId" TEXT NOT NULL, "fileName" TEXT NOT NULL, "filePath" TEXT NOT NULL, "mimeType" TEXT NOT NULL, "size" INTEGER NOT NULL, "uploadedById" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "EvidenceFile_pkey" PRIMARY KEY ("id"));
CREATE TABLE "ValidationReview" ("id" TEXT NOT NULL, "testRequestId" TEXT NOT NULL, "testExecutionId" TEXT NOT NULL, "analystId" TEXT NOT NULL, "status" "ReviewStatus" NOT NULL, "technicalAnalysis" TEXT, "checkedTestIdMatches" BOOLEAN NOT NULL DEFAULT false, "checkedBrandMatches" BOOLEAN NOT NULL DEFAULT false, "checkedAliasMatches" BOOLEAN NOT NULL DEFAULT false, "checkedAuthorizationServerMatches" BOOLEAN NOT NULL DEFAULT false, "checkedQaMatches" BOOLEAN NOT NULL DEFAULT false, "checkedRequiredEvidence" BOOLEAN NOT NULL DEFAULT false, "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "ValidationReview_pkey" PRIMARY KEY ("id"));
CREATE TABLE "BalanceLock" ("id" TEXT NOT NULL, "qaId" TEXT NOT NULL, "financialInstitutionId" TEXT NOT NULL, "sourceTestRequestId" TEXT NOT NULL, "lockReason" TEXT NOT NULL, "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "endsAt" TIMESTAMP(3), "status" "BalanceLockStatus" NOT NULL DEFAULT 'ACTIVE', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "BalanceLock_pkey" PRIMARY KEY ("id"));
CREATE TABLE "AuditLog" ("id" TEXT NOT NULL, "userId" TEXT NOT NULL, "action" TEXT NOT NULL, "entity" TEXT NOT NULL, "entityId" TEXT NOT NULL, "oldValue" JSONB, "newValue" JSONB, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id"));

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "QaAccount_userId_financialInstitutionId_accountType_key" ON "QaAccount"("userId", "financialInstitutionId", "accountType");
CREATE UNIQUE INDEX "TestPlan_name_key" ON "TestPlan"("name");
CREATE UNIQUE INDEX "TestModule_testPlanId_name_key" ON "TestModule"("testPlanId", "name");
CREATE UNIQUE INDEX "TestRule_name_key" ON "TestRule"("name");
CREATE UNIQUE INDEX "TestRequest_testId_financialInstitutionId_key" ON "TestRequest"("testId", "financialInstitutionId");

ALTER TABLE "QaAccount" ADD CONSTRAINT "QaAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "QaAccount" ADD CONSTRAINT "QaAccount_financialInstitutionId_fkey" FOREIGN KEY ("financialInstitutionId") REFERENCES "FinancialInstitution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TestModule" ADD CONSTRAINT "TestModule_testPlanId_fkey" FOREIGN KEY ("testPlanId") REFERENCES "TestPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TestRequest" ADD CONSTRAINT "TestRequest_financialInstitutionId_fkey" FOREIGN KEY ("financialInstitutionId") REFERENCES "FinancialInstitution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TestRequest" ADD CONSTRAINT "TestRequest_testPlanId_fkey" FOREIGN KEY ("testPlanId") REFERENCES "TestPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TestRequest" ADD CONSTRAINT "TestRequest_testModuleId_fkey" FOREIGN KEY ("testModuleId") REFERENCES "TestModule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TestRequest" ADD CONSTRAINT "TestRequest_assignedQaId_fkey" FOREIGN KEY ("assignedQaId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "TestRequest" ADD CONSTRAINT "TestRequest_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TestRequest" ADD CONSTRAINT "TestRequest_testRuleId_fkey" FOREIGN KEY ("testRuleId") REFERENCES "TestRule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TestExecution" ADD CONSTRAINT "TestExecution_testRequestId_fkey" FOREIGN KEY ("testRequestId") REFERENCES "TestRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TestExecution" ADD CONSTRAINT "TestExecution_qaId_fkey" FOREIGN KEY ("qaId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EvidenceFile" ADD CONSTRAINT "EvidenceFile_testExecutionId_fkey" FOREIGN KEY ("testExecutionId") REFERENCES "TestExecution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EvidenceFile" ADD CONSTRAINT "EvidenceFile_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ValidationReview" ADD CONSTRAINT "ValidationReview_testRequestId_fkey" FOREIGN KEY ("testRequestId") REFERENCES "TestRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ValidationReview" ADD CONSTRAINT "ValidationReview_testExecutionId_fkey" FOREIGN KEY ("testExecutionId") REFERENCES "TestExecution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ValidationReview" ADD CONSTRAINT "ValidationReview_analystId_fkey" FOREIGN KEY ("analystId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BalanceLock" ADD CONSTRAINT "BalanceLock_qaId_fkey" FOREIGN KEY ("qaId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BalanceLock" ADD CONSTRAINT "BalanceLock_financialInstitutionId_fkey" FOREIGN KEY ("financialInstitutionId") REFERENCES "FinancialInstitution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BalanceLock" ADD CONSTRAINT "BalanceLock_sourceTestRequestId_fkey" FOREIGN KEY ("sourceTestRequestId") REFERENCES "TestRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
