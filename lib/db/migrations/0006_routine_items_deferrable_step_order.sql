-- Unique step order per routine slot. DEFERRABLE INITIALLY IMMEDIATE checks
-- uniqueness at the end of each statement, not after each row, so two steps
-- can swap positions in one UPDATE. Drizzle cannot express DEFERRABLE, so this
-- constraint lives only in this migration, not in lib/db/schema.ts.
ALTER TABLE "routine_items"
  ADD CONSTRAINT "routine_items_slot_position_unique"
  UNIQUE ("user_id", "time_of_day", "position")
  DEFERRABLE INITIALLY IMMEDIATE;
