import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

// Next.js: next/font downloads the font at build time and serves it from our
// own domain, so the browser never calls Google. It also generates a fallback
// font with matching metrics, so text doesn't shift when the real font loads.
const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

// Next.js: `template` applies to child segments that set their own title;
// `default` is used when they don't.
export const metadata: Metadata = {
  title: {
    template: "%s · SkinLogic",
    default: "SkinLogic",
  },
  description:
    "Understand what is in your skincare and check your routine for conflicts.",
};

// Next.js: separate from `metadata` because the browser needs these values for
// the first paint. Metadata can be streamed in later; viewport can't.
export const viewport: Viewport = {
  // Same value as --background in globals.css; a meta tag can't read CSS variables.
  themeColor: "#fbf9f4",
  // Draw under the notch and home indicator; enables env(safe-area-inset-*).
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${plusJakartaSans.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">{children}</body>
    </html>
  );
}
