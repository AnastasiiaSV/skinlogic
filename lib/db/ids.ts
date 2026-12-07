import type { z } from "zod";

// Plain numbers at runtime, different types at compile time, so one entity's id
// cannot be passed where another's is expected. Zod's own brand is used so that
// z.number().brand<"IngredientId">() parses to exactly this type.
export type ActiveClassId = number & z.$brand<"ActiveClassId">;
export type IngredientId = number & z.$brand<"IngredientId">;
export type IngredientAliasId = number & z.$brand<"IngredientAliasId">;
