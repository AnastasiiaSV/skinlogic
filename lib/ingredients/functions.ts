import { z } from "zod";

// What an ingredient does in a formula. Stored in ingredients.functions (text[]),
// so this enum is the only guard against typos.
export const ingredientFunctionSchema = z.enum([
  "solvent",
  "humectant",
  "emollient",
  "skin-conditioning",
  "skin-protecting",
  "soothing",
  "exfoliant",
  "antioxidant",
  "antimicrobial",
  "preservative",
  "cleansing",
  "emulsifying",
  "viscosity-controlling",
  "buffering",
  "film-forming",
  "astringent",
  "perfuming",
]);

export type IngredientFunction = z.infer<typeof ingredientFunctionSchema>;
