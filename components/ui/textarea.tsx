import * as React from "react";

import { cn } from "@/lib/utils";

// Matches our Input: 16px text at every width (iOS zooms into smaller), the
// theme's focus outline, and an invalid state shown by the border alone. Grows
// with its text where field-sizing is supported; elsewhere it keeps its
// minimum height and scrolls.
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "field-sizing-content w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-2 text-field transition-colors placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
