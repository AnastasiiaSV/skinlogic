import type { Metadata } from "next";

export const metadata: Metadata = { title: "Shelf" };

export default function ShelfPage() {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-page-title">Shelf</h1>
      <p className="text-muted-foreground">Coming soon</p>
    </div>
  );
}
