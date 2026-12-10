import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { SEARCH_QUERY_MAX_LENGTH } from "@/lib/ingredients/search";

import {
  IngredientResults,
  IngredientResultsFallback,
} from "./ingredient-results";
import {
  IngredientSearch,
  IngredientSearchForm,
  type IngredientSearchLabels,
} from "./ingredient-search";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("IngredientsPage");

  return {
    title: t("title"),
    description: t("metaDescription"),
  };
}

// Next.js: partial prerendering. The page is built once into a static shell
// (heading, intro, and the fallbacks of the <Suspense> boundaries: an empty
// search field and the full list). The boundaries are holes: their content
// depends on ?q=, so it is rendered per request and streamed into the same
// response, where it replaces the fallbacks.
export default async function IngredientsPage({
  searchParams,
}: PageProps<"/ingredients">) {
  const t = await getTranslations("IngredientsPage");
  const searchLabels: IngredientSearchLabels = {
    label: t("search.label"),
    placeholder: t("search.placeholder"),
    clear: t("search.clear"),
  };

  return (
    // group/search: the results read the search form's pending state via
    // :has(), see ResultList in ingredient-results.tsx.
    <div className="group/search flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-page-title">{t("title")}</h1>
        <p className="text-reading text-muted-foreground">{t("intro")}</p>
      </header>

      <div className="flex flex-col gap-4">
        <Suspense
          fallback={
            <IngredientSearchForm
              labels={searchLabels}
              maxLength={SEARCH_QUERY_MAX_LENGTH}
              query=""
            />
          }
        >
          <IngredientSearch
            labels={searchLabels}
            maxLength={SEARCH_QUERY_MAX_LENGTH}
          />
        </Suspense>

        {/* Next.js: no key on this boundary. A new search is a transition, and
            React keeps already shown content during a transition instead of
            going back to the fallback: the old results stay (dimmed) until the
            new ones arrive. The fallback is the full list, see
            IngredientResultsFallback. */}
        <Suspense fallback={<IngredientResultsFallback />}>
          <IngredientResults searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
