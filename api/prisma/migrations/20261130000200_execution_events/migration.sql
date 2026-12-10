ALTER TABLE "Company" ADD COLUMN "eventSequence" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "AgentExecutionEvent" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "type" TEXT NOT NULL,
  "employeeId" TEXT,
  "taskId" TEXT,
  "executionId" TEXT,
  "visibility" TEXT NOT NULL DEFAULT 'company',
  "payload" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AgentExecutionEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AgentExecutionEvent_companyId_sequence_key" ON "AgentExecutionEvent"("companyId", "sequence");
CREATE INDEX "AgentExecutionEvent_companyId_sequence_idx" ON "AgentExecutionEvent"("companyId", "sequence");
CREATE INDEX "AgentExecutionEvent_taskId_createdAt_idx" ON "AgentExecutionEvent"("taskId", "createdAt");
ALTER TABLE "AgentExecutionEvent" ADD CONSTRAINT "AgentExecutionEvent_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
