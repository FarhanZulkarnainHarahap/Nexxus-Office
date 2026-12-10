ALTER TABLE "AgentExecutionEvent" ADD COLUMN "dedupKey" TEXT;
CREATE UNIQUE INDEX "AgentExecutionEvent_companyId_dedupKey_key" ON "AgentExecutionEvent"("companyId", "dedupKey");
