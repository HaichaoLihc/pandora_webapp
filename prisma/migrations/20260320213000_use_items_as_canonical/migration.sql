-- Ensure canonical items table exists
DO $$
BEGIN
  IF to_regclass('public.items') IS NULL THEN
    CREATE TABLE "items" (
      "id" TEXT NOT NULL,
      "category" TEXT,
      "url" TEXT,
      "name" TEXT,
      "description" TEXT,
      "price" TEXT,
      "dimensions" TEXT,
      "materials" TEXT,
      "image_paths" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]
    );
  END IF;
END $$;

-- Backfill items from legacy Item table when available
DO $$
BEGIN
  IF to_regclass('public."Item"') IS NOT NULL THEN
    INSERT INTO "items" ("id", "name", "description", "dimensions", "materials", "image_paths")
    SELECT
      i."id",
      i."name",
      i."description",
      i."dimensions",
      i."materials",
      COALESCE(i."imagePaths", ARRAY[]::TEXT[])
    FROM "Item" i
    WHERE NOT EXISTS (
      SELECT 1
      FROM "items" existing
      WHERE existing."id" = i."id"
    );
  END IF;
END $$;

-- Normalize and enforce key on items.id
DELETE FROM "items" WHERE "id" IS NULL OR btrim("id") = '';

DELETE FROM "items" a
USING "items" b
WHERE a.ctid < b.ctid
  AND a."id" = b."id";

ALTER TABLE "items"
  ALTER COLUMN "id" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "items_id_key" ON "items"("id");

-- Re-point ChoiceEvent foreign keys from legacy Item to items
ALTER TABLE "ChoiceEvent" DROP CONSTRAINT IF EXISTS "ChoiceEvent_itemAId_fkey";
ALTER TABLE "ChoiceEvent" DROP CONSTRAINT IF EXISTS "ChoiceEvent_itemBId_fkey";
ALTER TABLE "ChoiceEvent" DROP CONSTRAINT IF EXISTS "ChoiceEvent_winnerId_fkey";
ALTER TABLE "ChoiceEvent" DROP CONSTRAINT IF EXISTS "ChoiceEvent_loserId_fkey";

-- Remove orphan events that cannot reference items
DELETE FROM "ChoiceEvent" ce
WHERE NOT EXISTS (SELECT 1 FROM "items" i WHERE i."id" = ce."itemAId")
   OR NOT EXISTS (SELECT 1 FROM "items" i WHERE i."id" = ce."itemBId");

UPDATE "ChoiceEvent" ce
SET "winnerId" = NULL
WHERE ce."winnerId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "items" i WHERE i."id" = ce."winnerId");

UPDATE "ChoiceEvent" ce
SET "loserId" = NULL
WHERE ce."loserId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "items" i WHERE i."id" = ce."loserId");

ALTER TABLE "ChoiceEvent"
  ADD CONSTRAINT "ChoiceEvent_itemAId_fkey"
  FOREIGN KEY ("itemAId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ChoiceEvent"
  ADD CONSTRAINT "ChoiceEvent_itemBId_fkey"
  FOREIGN KEY ("itemBId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ChoiceEvent"
  ADD CONSTRAINT "ChoiceEvent_winnerId_fkey"
  FOREIGN KEY ("winnerId") REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ChoiceEvent"
  ADD CONSTRAINT "ChoiceEvent_loserId_fkey"
  FOREIGN KEY ("loserId") REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Drop legacy table
DROP TABLE IF EXISTS "Item";
