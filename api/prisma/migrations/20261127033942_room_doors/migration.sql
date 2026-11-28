-- AlterTable
ALTER TABLE "Room" ADD COLUMN     "doors" JSONB NOT NULL DEFAULT '[]';
