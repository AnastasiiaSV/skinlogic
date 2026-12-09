import type { Metadata } from "next";

export const metadata: Metadata = { title: "Routine" };

export default function RoutinePage() {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-page-title">Routine</h1>
      <p className="text-muted-foreground">Coming soon</p>
    </div>
  );
}
