import type { Metadata } from "next";

export const metadata: Metadata = { title: "Scan" };

// TODO(scan): this becomes a step-by-step flow without the tab bar, probably in
// its own route group, because a page can't opt out of its parent layout.
export default function ScanPage() {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-page-title">Scan</h1>
      <p className="text-muted-foreground">Coming soon</p>
    </div>
  );
}
