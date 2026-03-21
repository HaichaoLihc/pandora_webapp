-- Add metadata fields to Item
ALTER TABLE "Item"
  ADD COLUMN IF NOT EXISTS "name" TEXT,
  ADD COLUMN IF NOT EXISTS "description" TEXT,
  ADD COLUMN IF NOT EXISTS "dimensions" TEXT,
  ADD COLUMN IF NOT EXISTS "materials" TEXT,
  ADD COLUMN IF NOT EXISTS "imagePaths" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Add userId to ChoiceEvent
ALTER TABLE "ChoiceEvent"
  ADD COLUMN IF NOT EXISTS "userId" TEXT;

-- Attempt to backfill from scoped session ids (userId:roundId)
UPDATE "ChoiceEvent"
SET "userId" = split_part("sessionId", ':', 1)
WHERE "userId" IS NULL
  AND split_part("sessionId", ':', 1) IN (SELECT "id" FROM "User");

-- Ensure a fallback user exists for legacy events
INSERT INTO "User" ("id", "username", "createdAt", "updatedAt")
VALUES ('legacy_migration_user_20260320', 'legacy_migration_user_20260320', NOW(), NOW())
ON CONFLICT DO NOTHING;

UPDATE "ChoiceEvent"
SET "userId" = 'legacy_migration_user_20260320'
WHERE "userId" IS NULL;

ALTER TABLE "ChoiceEvent"
  ALTER COLUMN "userId" SET NOT NULL;

CREATE INDEX IF NOT EXISTS "ChoiceEvent_userId_createdAt_idx" ON "ChoiceEvent"("userId", "createdAt");

ALTER TABLE "ChoiceEvent" DROP CONSTRAINT IF EXISTS "ChoiceEvent_userId_fkey";

ALTER TABLE "ChoiceEvent"
  ADD CONSTRAINT "ChoiceEvent_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SessionPair is no longer required for random-pair strategy
DROP TABLE IF EXISTS "SessionPair";
