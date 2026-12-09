ALTER TABLE "active_classes" ADD COLUMN "usage_note" text;--> statement-breakpoint
-- Edited by hand: the generated `ADD COLUMN "label" text NOT NULL` fails on a table
-- that already has rows (they would get NULL). Add the column as nullable, backfill
-- it with the normalized alias (the next seed writes the original spelling), then
-- set NOT NULL. The end state matches the schema snapshot.
ALTER TABLE "ingredient_aliases" ADD COLUMN "label" text;--> statement-breakpoint
UPDATE "ingredient_aliases" SET "label" = "alias";--> statement-breakpoint
ALTER TABLE "ingredient_aliases" ALTER COLUMN "label" SET NOT NULL;
