-- Trigram matching for ingredient search. Drizzle cannot declare extensions in the schema.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
