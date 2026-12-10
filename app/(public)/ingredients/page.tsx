import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { getIngredientList } from "@/lib/ingredients/queries";

import { IngredientListItem } from "./ingredient-list-item";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("IngredientsPage");

  return {
    title: t("title"),
    description: t("metaDescription"),
  };
}

export default async function IngredientsPage() {
  const [t, ingredients] = await Promise.all([
    getTranslations("IngredientsPage"),
    getIngredientList(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-page-title">{t("title")}</h1>
        <p className="text-reading text-muted-foreground">{t("intro")}</p>
        <p className="text-caption text-muted-foreground">
          {t("count", { count: ingredients.length })}
        </p>
      </header>

      <ul className="flex flex-col divide-y border-y">
        {ingredients.map((ingredient) => (
          <li key={ingredient.slug}>
            <IngredientListItem ingredient={ingredient} />
          </li>
        ))}
      </ul>
    </div>
  );
}
