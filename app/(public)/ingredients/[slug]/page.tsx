import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { displayName, labelsSeenOnPackaging } from "@/lib/ingredients/display";
import {
  getActiveClassMembers,
  getIngredientPage,
  getIngredientSlugs,
} from "@/lib/ingredients/queries";
import { isValidSlug } from "@/lib/ingredients/slug";

// Next.js: the whole page must be produced by prerendering. The build fails if
// anything on it reads request data or uncached data. A slug that was not
// prerendered is rendered on its first request before anything is sent, so
// notFound() can still answer with a real 404 instead of a streamed 200.
export const ensureStatic = "navigation";

// Next.js: runs at build time; every slug returned here becomes a static HTML
// page. With Cache Components an empty list fails the build, which is what we
// want: an empty database must not ship an encyclopedia without pages.
export async function generateStaticParams() {
  const slugs = await getIngredientSlugs();
  return slugs.map((slug) => ({ slug }));
}

async function loadIngredient(slug: string) {
  // Next.js: notFound() throws; Next renders the nearest not-found.tsx instead.
  // An invalid slug never reaches the database.
  if (!isValidSlug(slug)) {
    notFound();
  }

  const ingredient = await getIngredientPage(slug);
  if (ingredient === null) {
    notFound();
  }
  return ingredient;
}

export async function generateMetadata({
  params,
}: PageProps<"/ingredients/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  // The same cached call as in the page: one database query for both.
  const ingredient = await loadIngredient(slug);

  return {
    title: displayName(ingredient),
    description: ingredient.description,
  };
}

export default async function IngredientPage({
  params,
}: PageProps<"/ingredients/[slug]">) {
  const { slug } = await params;
  const ingredient = await loadIngredient(slug);
  const { activeClass, commonName, inciName } = ingredient;

  const [t, tFunction, tDisclaimer] = await Promise.all([
    getTranslations("IngredientPage"),
    getTranslations("IngredientFunctions"),
    getTranslations("Disclaimer"),
  ]);

  const classmates =
    activeClass === null
      ? []
      : (await getActiveClassMembers(activeClass.id)).filter(
          (member) => member.slug !== slug,
        );
  const labels = labelsSeenOnPackaging(ingredient.aliases, ingredient);

  let group: string | null = null;
  if (activeClass !== null) {
    group = activeClass.name;
  } else if (ingredient.isFragrance) {
    group = t("groups.fragrance");
  } else if (ingredient.isPotentialIrritant) {
    group = t("groups.potentialIrritant");
  }

  return (
    <article className="flex flex-col gap-8">
      <header className="flex flex-col items-start gap-2">
        <h1 className="text-page-title">{displayName(ingredient)}</h1>
        {commonName !== null && (
          <p className="text-body text-muted-foreground">
            {t("inciName", { name: inciName })}
          </p>
        )}
        {/* A group, not a finding: neutral colors, never severity or primary. */}
        {group !== null && <Badge variant="secondary">{group}</Badge>}
      </header>

      <p className="text-reading">{ingredient.description}</p>

      <Section title={t("functionsTitle")}>
        <ul className="list-disc pl-5 text-reading">
          {ingredient.functions.map((fn) => (
            <li key={fn}>{tFunction(fn)}</li>
          ))}
        </ul>
      </Section>

      {activeClass !== null && (
        <Section title={t("activeClassTitle")}>
          <h3 className="text-body font-semibold">{activeClass.name}</h3>
          {activeClass.description !== null && (
            <p className="text-reading">{activeClass.description}</p>
          )}
          {activeClass.usageNote !== null && (
            <>
              <h3 className="text-body font-semibold">{t("usageNoteTitle")}</h3>
              <p className="text-reading">{activeClass.usageNote}</p>
            </>
          )}
        </Section>
      )}

      {classmates.length > 0 && (
        <Section title={t("sameClassTitle")}>
          <ul className="flex flex-col">
            {classmates.map((member) => (
              <li key={member.slug}>
                <Link
                  href={`/ingredients/${member.slug}`}
                  className="inline-flex min-h-11 items-center rounded-lg text-reading text-primary underline underline-offset-4"
                >
                  {member.name}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {(ingredient.isFragrance || ingredient.isPotentialIrritant) && (
        <section className="flex flex-col gap-2 rounded-xl border bg-card p-4">
          <h2 className="text-section">{t("notesTitle")}</h2>
          {ingredient.isFragrance && (
            <p className="text-reading">{t("notes.fragrance")}</p>
          )}
          {ingredient.isPotentialIrritant && (
            <p className="text-reading">{t("notes.irritant")}</p>
          )}
        </section>
      )}

      {labels.length > 0 && (
        <Section title={t("labelsTitle")}>
          <ul className="flex flex-wrap gap-2">
            {labels.map((label) => (
              <li key={label}>
                <Badge variant="outline">{label}</Badge>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <footer className="flex flex-col gap-1 text-caption text-muted-foreground">
        {ingredient.cosingRef !== null && (
          <p>
            {t("sourceTitle")}:{" "}
            <a
              href={`https://ec.europa.eu/growth/tools-databases/cosing/details/${ingredient.cosingRef}`}
              rel="noopener noreferrer"
              target="_blank"
              className="underline underline-offset-4"
            >
              {t("cosingLink")}
            </a>
          </p>
        )}
        <p>{t("updated", { date: ingredient.updatedAt })}</p>
      </footer>

      <p className="rounded-xl bg-muted p-4 text-body text-muted-foreground">
        {tDisclaimer("full")}
      </p>
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-section">{title}</h2>
      {children}
    </section>
  );
}
