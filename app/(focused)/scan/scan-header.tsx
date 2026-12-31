import { ChevronLeft, X } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { Ref } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ScanHeaderProps {
  title: string;
  current: number;
  total: number;
  /** Absent on the first step, which has nowhere to go back to. */
  onBack?: () => void;
  onCancel: () => void;
  /** A save is running: leaving now would drop the draft mid-request. */
  busy: boolean;
  headingRef: Ref<HTMLHeadingElement>;
}

/** The step's title and progress, with back and cancel; no app navigation. */
export function ScanHeader({
  title,
  current,
  total,
  onBack,
  onCancel,
  busy,
  headingRef,
}: ScanHeaderProps) {
  const t = useTranslations("ScanPage");

  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex w-full max-w-160 flex-col gap-2 px-page pt-2 pb-3">
        <div className="flex items-center gap-2">
          {onBack ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={onBack}
              disabled={busy}
              aria-label={t("back")}
            >
              <ChevronLeft aria-hidden className="size-6" />
            </Button>
          ) : (
            // Keeps the title centred on the first step.
            <span aria-hidden className="size-11 shrink-0" />
          )}
          <div className="flex min-w-0 flex-1 flex-col items-center text-center">
            {/* tabIndex -1: the flow moves focus here when the step changes,
                so a screen reader starts reading the new step. */}
            <h1 ref={headingRef} tabIndex={-1} className="text-section">
              {title}
            </h1>
            <p className="text-caption text-muted-foreground">
              {t("progress", { current, total })}
            </p>
          </div>
          {/* Next.js: onNavigate runs only for a client-side navigation by this
              link, not for a link opened in a new tab: the draft is dropped
              only when the user actually leaves it. preventDefault() in it
              cancels the navigation; a link has no disabled attribute. */}
          <Link
            href="/shelf"
            onNavigate={(event) => {
              if (busy) {
                event.preventDefault();
                return;
              }
              onCancel();
            }}
            aria-disabled={busy || undefined}
            aria-label={t("cancel")}
            className={cn(buttonVariants({ variant: "ghost", size: "icon" }))}
          >
            <X aria-hidden className="size-6" />
          </Link>
        </div>
        <div aria-hidden className="flex gap-1">
          {Array.from({ length: total }, (_, index) => (
            <span
              key={index}
              className={cn(
                "h-1 flex-1 rounded-full",
                index < current ? "bg-primary" : "bg-muted",
              )}
            />
          ))}
        </div>
      </div>
    </header>
  );
}
