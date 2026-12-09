import { z } from "zod";

import { ingredientFunctionSchema } from "@/lib/ingredients/functions";
import { normalizeIngredientName } from "@/lib/ingredients/normalize";
import { slugPattern } from "@/lib/ingredients/slug";

import { ambiguousNames } from "./data/ambiguous-names";

const slugSchema = z.string().regex(slugPattern, "must be a kebab-case slug");
const textSchema = z.string().trim().min(1);

// Strict objects: a misspelled optional field is an error, not a silent default.
const activeClassSchema = z.strictObject({
  slug: slugSchema,
  name: textSchema,
  description: textSchema.nullable().default(null),
  usageNote: textSchema.nullable().default(null),
});

const ingredientSchema = z
  .strictObject({
    slug: slugSchema,
    inciName: textSchema,
    commonName: textSchema.nullable().default(null),
    /** Extra names only: the INCI and common names are added automatically. */
    aliases: z.array(textSchema).default([]),
    description: textSchema,
    functions: z.array(ingredientFunctionSchema).min(1),
    /** Slug of an active class. */
    activeClass: slugSchema.nullable().default(null),
    isFragrance: z.boolean().default(false),
    isPotentialIrritant: z.boolean().default(false),
    cosingRef: textSchema.nullable().default(null),
  })
  // The product card shows each ingredient in exactly one group.
  .refine(
    (ingredient) =>
      [
        ingredient.activeClass !== null,
        ingredient.isFragrance,
        ingredient.isPotentialIrritant,
      ].filter(Boolean).length <= 1,
    {
      error: (issue) => {
        const { slug } = issue.input as { slug: string };
        return `"${slug}": activeClass, isFragrance and isPotentialIrritant exclude each other`;
      },
    },
  );

const seedSchema = z
  .strictObject({
    activeClasses: z.array(activeClassSchema),
    ingredients: z.array(ingredientSchema),
  })
  .superRefine(({ activeClasses, ingredients }, ctx) => {
    const report = (message: string) =>
      ctx.addIssue({ code: "custom", message });

    for (const slug of findDuplicates(activeClasses.map((row) => row.slug))) {
      report(`active class slug "${slug}" is used more than once`);
    }
    for (const slug of findDuplicates(ingredients.map((row) => row.slug))) {
      report(`ingredient slug "${slug}" is used more than once`);
    }

    const classSlugs = new Set(activeClasses.map((row) => row.slug));
    const aliasOwners = new Map<string, string>();

    for (const ingredient of ingredients) {
      const { slug, activeClass } = ingredient;

      if (activeClass !== null && !classSlugs.has(activeClass)) {
        report(`"${slug}": unknown active class "${activeClass}"`);
      }

      // INCI names are aliases too, so this also catches duplicate INCI names.
      for (const { alias } of collectAliases(ingredient)) {
        if (ambiguousNames.has(alias)) {
          report(`"${slug}": "${alias}" is ambiguous and cannot be an alias`);
        }

        const owner = aliasOwners.get(alias);
        if (owner !== undefined) {
          report(`alias "${alias}" is claimed by "${owner}" and "${slug}"`);
        }
        aliasOwners.set(alias, slug);
      }
    }
  });

export type SeedActiveClassInput = z.input<typeof activeClassSchema>;
export type SeedIngredientInput = z.input<typeof ingredientSchema>;
export type SeedIngredient = z.output<typeof ingredientSchema>;
export type SeedData = z.output<typeof seedSchema>;

/** Throws an error that lists every problem found. */
export function parseSeed(input: unknown): SeedData {
  const result = seedSchema.safeParse(input);

  if (!result.success) {
    throw new Error(`Invalid seed data:\n${z.prettifyError(result.error)}`);
  }

  return result.data;
}

export interface SeedAlias {
  /** The spelling shown to users, e.g. "Aqua/Water". */
  label: string;
  /** The normalized form that names are matched by. */
  alias: string;
}

/** Every name the ingredient can be matched by, without repeated aliases. */
export function collectAliases(
  ingredient: Pick<SeedIngredient, "inciName" | "commonName" | "aliases">,
): SeedAlias[] {
  // The order decides which spelling becomes the label: when two names normalize
  // to the same alias, the first one wins.
  const labels = [ingredient.inciName];
  if (ingredient.commonName !== null) {
    labels.push(ingredient.commonName);
  }
  labels.push(...ingredient.aliases);

  const byAlias = new Map<string, SeedAlias>();
  for (const rawLabel of labels) {
    const label = rawLabel.trim();
    const alias = normalizeIngredientName(label);
    if (!byAlias.has(alias)) {
      byAlias.set(alias, { label, alias });
    }
  }

  return [...byAlias.values()];
}

function findDuplicates(values: string[]): Set<string> {
  return new Set(
    values.filter((value, index) => values.indexOf(value) !== index),
  );
}
