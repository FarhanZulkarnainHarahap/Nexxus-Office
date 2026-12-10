CREATE TYPE "OperationStatus" AS ENUM ('PENDING', 'RUNNING', 'WAITING_INPUT', 'WAITING_APPROVAL', 'SUCCEEDED', 'FAILED', 'PAUSED', 'CANCELLED', 'RECONCILE_REQUIRED');
CREATE TYPE "OperationEffect" AS ENUM ('NONE', 'IDEMPOTENT', 'EXTERNAL');

CREATE TABLE "ExecutionOperation" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "taskId" TEXT NOT NULL,
  "executionId" TEXT,
  "key" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "status" "OperationStatus" NOT NULL DEFAULT 'PENDING',
  "effect" "OperationEffect" NOT NULL DEFAULT 'NONE',
  "idempotencyKey" TEXT NOT NULL,
  "input" JSONB NOT NULL DEFAULT '{}',
  "result" JSONB,
  "attempt" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 3,
  "timeoutMs" INTEGER,
  "leaseOwner" TEXT,
  "leaseUntil" TIMESTAMP(3),
  "timeoutAt" TIMESTAMP(3),
  "error" TEXT,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ExecutionOperation_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "OperationDependency" (
  "operationId" TEXT NOT NULL,
  "dependsOnId" TEXT NOT NULL,
  CONSTRAINT "OperationDependency_pkey" PRIMARY KEY ("operationId", "dependsOnId")
);
CREATE UNIQUE INDEX "ExecutionOperation_taskId_key_key" ON "ExecutionOperation"("taskId", "key");
CREATE UNIQUE INDEX "ExecutionOperation_companyId_idempotencyKey_key" ON "ExecutionOperation"("companyId", "idempotencyKey");
CREATE INDEX "ExecutionOperation_companyId_status_leaseUntil_idx" ON "ExecutionOperation"("companyId", "status", "leaseUntil");
CREATE INDEX "ExecutionOperation_taskId_status_idx" ON "ExecutionOperation"("taskId", "status");
CREATE INDEX "OperationDependency_dependsOnId_idx" ON "OperationDependency"("dependsOnId");
ALTER TABLE "ExecutionOperation" ADD CONSTRAINT "ExecutionOperation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExecutionOperation" ADD CONSTRAINT "ExecutionOperation_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExecutionOperation" ADD CONSTRAINT "ExecutionOperation_executionId_fkey" FOREIGN KEY ("executionId") REFERENCES "TaskExecution"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "OperationDependency" ADD CONSTRAINT "OperationDependency_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "ExecutionOperation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OperationDependency" ADD CONSTRAINT "OperationDependency_dependsOnId_fkey" FOREIGN KEY ("dependsOnId") REFERENCES "ExecutionOperation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InteractionRequest" ADD COLUMN "operationId" TEXT;
CREATE INDEX "InteractionRequest_operationId_status_idx" ON "InteractionRequest"("operationId", "status");
ALTER TABLE "InteractionRequest" ADD CONSTRAINT "InteractionRequest_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "ExecutionOperation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
