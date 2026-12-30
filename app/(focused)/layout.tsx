import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";

import { MarkSignedIn } from "@/components/mark-signed-in";

// Next.js: a route group with its own layout. A page can't opt out of its
// parent's layout, so the scan flow, which has no tab bar, lives here rather
// than in (app). The folder name in brackets doesn't appear in the URL: this
// is still /scan, and both groups share the root layout, so moving between
// them is a client-side navigation, not a full page load.
//
// Each page checks the session itself, as in (app).
export default async function FocusedLayout({ children }: LayoutProps<"/">) {
  const messages = await getMessages();

  return (
    // i18n: the provider makes messages available to useTranslations in
    // Client Components below it. Without the messages prop it would send
    // every message to the browser in this page's payload; here it sends only
    // the namespaces the scan flow uses. It lives in this layout, not the root
    // one, so public pages don't carry these messages at all.
    <NextIntlClientProvider
      messages={{
        ScanPage: messages.ScanPage,
        IngredientGroup: messages.IngredientGroup,
        NoData: messages.NoData,
      }}
    >
      <MarkSignedIn />
      <div className="flex flex-1 flex-col">{children}</div>
    </NextIntlClientProvider>
  );
}
