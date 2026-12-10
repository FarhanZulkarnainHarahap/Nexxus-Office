CREATE TABLE "InteractionResponseRevision" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "response" JSONB NOT NULL,
  "submittedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InteractionResponseRevision_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "InteractionResponseRevision_requestId_version_key" ON "InteractionResponseRevision"("requestId", "version");
CREATE INDEX "InteractionResponseRevision_requestId_createdAt_idx" ON "InteractionResponseRevision"("requestId", "createdAt");
ALTER TABLE "InteractionResponseRevision" ADD CONSTRAINT "InteractionResponseRevision_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "InteractionRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InteractionResponseRevision" ADD CONSTRAINT "InteractionResponseRevision_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
