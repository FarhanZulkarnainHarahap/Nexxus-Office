ALTER TABLE "InteractionRequest" ADD COLUMN "expiresAt" TIMESTAMP(3);
CREATE INDEX "InteractionRequest_companyId_expiresAt_idx" ON "InteractionRequest"("companyId", "expiresAt");
