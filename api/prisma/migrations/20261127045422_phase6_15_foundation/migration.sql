-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "defaultOfficeId" TEXT,
ADD COLUMN     "settings" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "InteriorDesignProposal" ADD COLUMN     "appliedVersion" INTEGER,
ADD COLUMN     "baseVersion" INTEGER,
ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "floorId" TEXT,
ADD COLUMN     "roomId" TEXT,
ADD COLUMN     "selectedIndex" INTEGER;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "depth" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "scheduledFor" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "TaskDeliverable" ADD COLUMN     "fileId" TEXT;

-- CreateTable
CREATE TABLE "FileObject" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "uploadedById" TEXT,
    "employeeId" TEXT,
    "projectId" TEXT,
    "taskId" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'upload',
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FileObject_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FileObject_storageKey_key" ON "FileObject"("storageKey");

-- CreateIndex
CREATE INDEX "FileObject_companyId_createdAt_idx" ON "FileObject"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "FileObject_taskId_idx" ON "FileObject"("taskId");

-- CreateIndex
CREATE INDEX "FileObject_projectId_idx" ON "FileObject"("projectId");

-- AddForeignKey
ALTER TABLE "FileObject" ADD CONSTRAINT "FileObject_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FileObject" ADD CONSTRAINT "FileObject_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;
