CREATE TYPE "ImportBatchStatus" AS ENUM ('PREVIEWED', 'IMPORTED', 'FAILED');

CREATE TABLE "SpreadsheetImportBatch" (
  "id" TEXT NOT NULL,
  "status" "ImportBatchStatus" NOT NULL DEFAULT 'PREVIEWED',
  "baseFileName" TEXT NOT NULL,
  "reexecutionFileName" TEXT NOT NULL,
  "config" JSONB NOT NULL,
  "summary" JSONB NOT NULL,
  "validRows" JSONB NOT NULL,
  "inconsistencies" JSONB NOT NULL,
  "importSummary" JSONB,
  "createdById" TEXT NOT NULL,
  "importedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SpreadsheetImportBatch_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "SpreadsheetImportBatch"
  ADD CONSTRAINT "SpreadsheetImportBatch_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
