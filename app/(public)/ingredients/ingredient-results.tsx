import Link from "next/link";
import { getTranslations } from "next-intl/server";

import {
  getIngredientList,
  type IngredientListEntry,
  searchIngredients,
} from "@/lib/ingredients/queries";
import {
  getSearchMode,
  parseSearchQuery,
  SEARCH_MIN_QUERY_LENGTH,
} from "@/lib/ingredients/search";

import { IngredientListItem } from "./ingredient-list-item";

/**
 * The list for the current ?q=: every ingredient, or the search results.
 *
 * Next.js: this is the only component on the page that reads searchParams, so
 * it is the only part rendered per request. The page passes the promise in
 * unresolved and wraps this component in <Suspense>; awaiting it in the page
 * would make the whole page dynamic.
 */
export async function IngredientResults({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { q } = await searchParams;
  const query = parseSearchQuery(q);
  const ingredients = await searchIngredients(query);

  return <ResultList query={query} ingredients={ingredients} />;
}

/**
 * The full list, used as the Suspense fallback. Its data is cached, so it is
 * part of the static shell: visitors and crawlers without JavaScript, which
 * never see streamed content, still get every ingredient and link.
 */
export async function IngredientResultsFallback() {
  const ingredients = await getIngredientList();
  return <ResultList query="" ingredients={ingredients} />;
}

async function ResultList({
  query,
  ingredients,
}: {
  query: string;
  ingredients: IngredientListEntry[];
}) {
  const t = await getTranslations("IngredientsPage");

  const mode = getSearchMode(query);
  let status: string;
  if (mode === "browse") {
    status = t("count", { count: ingredients.length });
  } else if (mode === "tooShort") {
    // searchIngredients returned the full list.
    status = t("queryTooShort", { min: SEARCH_MIN_QUERY_LENGTH });
  } else if (ingredients.length === 0) {
    status = t("noResults", { query });
  } else {
    status = t("resultsCount", { count: ingredients.length, query });
  }

  return (
    // Dimmed while the search field is waiting for new results.
    <div className="flex flex-col gap-4 transition-opacity group-has-data-pending/search:opacity-60">
      {/* A live region: screen readers announce the new count after a search.
          It stays mounted between searches, which announcing requires. */}
      <p role="status" className="text-caption text-muted-foreground">
        {status}
      </p>

      {ingredients.length === 0 ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-reading">{t("noResultsHint")}</p>
          <Link
            href="/ingredients"
            className="inline-flex min-h-11 items-center rounded-lg font-medium text-primary underline underline-offset-4"
          >
            {t("showAll")}
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col divide-y border-y">
          {ingredients.map((ingredient) => (
            <li key={ingredient.slug}>
              <IngredientListItem ingredient={ingredient} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
