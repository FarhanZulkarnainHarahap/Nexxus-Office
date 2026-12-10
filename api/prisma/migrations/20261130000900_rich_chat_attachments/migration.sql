ALTER TABLE "FileObject" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "provenance" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN "validationStatus" TEXT NOT NULL DEFAULT 'UNVERIFIED';
ALTER TABLE "Message" ADD COLUMN "replyToId" TEXT;
CREATE INDEX "Message_replyToId_idx" ON "Message"("replyToId");
ALTER TABLE "Message" ADD CONSTRAINT "Message_replyToId_fkey" FOREIGN KEY ("replyToId") REFERENCES "Message"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "GroupMessage_replyToId_idx" ON "GroupMessage"("replyToId");
ALTER TABLE "GroupMessage" ADD CONSTRAINT "GroupMessage_replyToId_fkey" FOREIGN KEY ("replyToId") REFERENCES "GroupMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "ChatAttachment" (
  "id" TEXT NOT NULL,
  "fileId" TEXT NOT NULL,
  "messageId" TEXT,
  "groupMessageId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChatAttachment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ChatAttachment_exactly_one_message" CHECK (("messageId" IS NOT NULL)::int + ("groupMessageId" IS NOT NULL)::int = 1)
);
CREATE UNIQUE INDEX "ChatAttachment_messageId_fileId_key" ON "ChatAttachment"("messageId", "fileId");
CREATE UNIQUE INDEX "ChatAttachment_groupMessageId_fileId_key" ON "ChatAttachment"("groupMessageId", "fileId");
CREATE INDEX "ChatAttachment_fileId_idx" ON "ChatAttachment"("fileId");
ALTER TABLE "ChatAttachment" ADD CONSTRAINT "ChatAttachment_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "FileObject"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatAttachment" ADD CONSTRAINT "ChatAttachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatAttachment" ADD CONSTRAINT "ChatAttachment_groupMessageId_fkey" FOREIGN KEY ("groupMessageId") REFERENCES "GroupMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
