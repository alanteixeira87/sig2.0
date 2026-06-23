CREATE TABLE "TestSchedule" (
  "id" TEXT NOT NULL,
  "testRequestId" TEXT NOT NULL,
  "qaId" TEXT NOT NULL,
  "brandName" TEXT NOT NULL,
  "segment" "Segment" NOT NULL,
  "testName" TEXT NOT NULL,
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3) NOT NULL,
  "instructions" TEXT NOT NULL,
  "googleUrl" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TestSchedule_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TestSchedule_testRequestId_key" ON "TestSchedule"("testRequestId");

ALTER TABLE "TestSchedule"
  ADD CONSTRAINT "TestSchedule_testRequestId_fkey"
  FOREIGN KEY ("testRequestId") REFERENCES "TestRequest"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TestSchedule"
  ADD CONSTRAINT "TestSchedule_qaId_fkey"
  FOREIGN KEY ("qaId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
