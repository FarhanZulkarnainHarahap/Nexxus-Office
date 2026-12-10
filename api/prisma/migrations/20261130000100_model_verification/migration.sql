-- Additive: existing model IDs, employee selections and provider relationships are preserved.
ALTER TABLE "AIModel" ADD COLUMN "verification" JSONB NOT NULL DEFAULT '{}';
