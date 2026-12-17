import Link from "next/link";
import { getTranslations } from "next-intl/server";

// Sign-in and sign-up: no navigation to leave the form for, only the brand.
export default async function AuthLayout({ children }: LayoutProps<"/">) {
  const t = await getTranslations("Shell");

  return (
    <>
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 w-full max-w-160 items-center px-page">
          <Link
            href="/"
            className="inline-flex h-11 items-center rounded-lg text-section text-primary"
          >
            {t("brand")}
          </Link>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-96 flex-1 flex-col px-page py-12">
        {children}
      </main>
    </>
  );
}
