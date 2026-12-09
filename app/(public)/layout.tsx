import Link from "next/link";

// Next.js: a folder in parentheses is a route group. It gives its pages a shared
// layout without adding a URL segment: (public)/page.tsx is still "/".
//
// TODO(not-found): the root app/not-found.tsx is outside both route groups, so
// this layout won't wrap it. It must render the public header and footer itself.
export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 w-full max-w-160 items-center justify-between px-page">
          <Link
            href="/"
            className="inline-flex h-11 items-center rounded-lg text-section text-primary"
          >
            SkinLogic
          </Link>
          {/* TODO(auth): add "Sign in" once the auth library is chosen. */}
          <nav aria-label="Main">
            <Link
              href="/ingredients"
              className="inline-flex h-11 items-center rounded-lg font-medium hover:text-primary"
            >
              Ingredients
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-160 flex-1 flex-col px-page py-8">
        {children}
      </main>
      <footer className="border-t pb-[env(safe-area-inset-bottom)]">
        <p className="mx-auto w-full max-w-160 px-page py-4 text-caption text-muted-foreground">
          Information only, not medical advice.
        </p>
      </footer>
    </>
  );
}
