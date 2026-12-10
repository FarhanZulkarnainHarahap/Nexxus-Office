CREATE TYPE "InteractionStatus" AS ENUM ('PENDING', 'DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED');

CREATE TABLE "InteractionRequest" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "taskId" TEXT NOT NULL,
  "employeeId" TEXT,
  "kind" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "status" "InteractionStatus" NOT NULL DEFAULT 'PENDING',
  "schema" JSONB NOT NULL,
  "draft" JSONB,
  "response" JSONB,
  "submittedById" TEXT,
  "submittedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InteractionRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "InteractionRequest_companyId_status_idx" ON "InteractionRequest"("companyId", "status");
CREATE INDEX "InteractionRequest_taskId_status_idx" ON "InteractionRequest"("taskId", "status");
ALTER TABLE "InteractionRequest" ADD CONSTRAINT "InteractionRequest_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InteractionRequest" ADD CONSTRAINT "InteractionRequest_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InteractionRequest" ADD CONSTRAINT "InteractionRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "InteractionRequest" ADD CONSTRAINT "InteractionRequest_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
