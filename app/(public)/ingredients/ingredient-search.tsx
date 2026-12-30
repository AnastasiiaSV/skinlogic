"use client";

import { Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  type ChangeEvent,
  type FormEvent,
  type MouseEvent,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const SEARCH_PATH = "/ingredients";
const DEBOUNCE_MS = 300;

// i18n: the texts are translated on the server and passed in as props, like
// NavLink's labels. NextIntlClientProvider lives only in the (focused) layout,
// for the scan flow; the public pages don't carry it for three strings.
export interface IngredientSearchLabels {
  label: string;
  placeholder: string;
  clear: string;
}

interface IngredientSearchProps {
  labels: IngredientSearchLabels;
  maxLength: number;
}

/**
 * The search field with the current ?q= from the URL.
 *
 * Next.js: useSearchParams reads the request URL, which doesn't exist while the
 * static shell is prerendered. So this component must sit inside <Suspense>:
 * the shell gets the fallback, and the real field is rendered per request.
 * The page uses <IngredientSearchForm query="" /> as that fallback, so the
 * shell already has a working field and nothing jumps when this one replaces it.
 */
export function IngredientSearch(props: IngredientSearchProps) {
  // The results' rule (parseSearchQuery) without pulling Zod into the bundle:
  // a repeated ?q= counts as no query. A too long one can't be typed here.
  const values = useSearchParams().getAll("q");
  const query = values.length === 1 ? (values[0] ?? "") : "";
  return <IngredientSearchForm {...props} query={query} />;
}

/**
 * Without JavaScript this is a plain GET form: Enter loads /ingredients?q=….
 * With JavaScript it searches while the user types.
 */
export function IngredientSearchForm({
  labels,
  maxLength,
  query,
}: IngredientSearchProps & { query: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const [text, setText] = useState(query);
  // The query this field last sent to the URL (or found there).
  const [requestedQuery, setRequestedQuery] = useState(query);
  const [previousQuery, setPreviousQuery] = useState(query);

  // Adjusting state while rendering, when a prop changes (React docs: "You
  // might not need an effect"). When the URL's query changes to something this
  // field didn't ask for (back/forward, the header link, "Show all"), show it.
  // When it is the echo of our own navigation, keep the text: the user may
  // have typed more since.
  if (query !== previousQuery) {
    setPreviousQuery(query);
    if (query !== requestedQuery) {
      setRequestedQuery(query);
      setText(query);
    }
  }

  useEffect(() => () => clearTimeout(debounceRef.current), []);

  function search(value: string) {
    clearTimeout(debounceRef.current);
    const nextQuery = value.trim();
    if (nextQuery === requestedQuery) {
      return;
    }
    setRequestedQuery(nextQuery);

    const href =
      nextQuery === ""
        ? SEARCH_PATH
        : `${SEARCH_PATH}?${new URLSearchParams({ q: nextQuery })}`;
    // Next.js: a navigation inside startTransition keeps the current UI on
    // screen until the new RSC payload is ready, and isPending says it's in
    // flight. replace, not push: one history entry per search, not per letter.
    // scroll: false keeps the field where it is instead of jumping to the top.
    startTransition(() => {
      router.replace(href, { scroll: false });
    });
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const { value } = event.target;
    setText(value);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => search(value), DEBOUNCE_MS);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // With JS, Enter searches at once instead of reloading the page.
    event.preventDefault();
    search(text);
  }

  function handleClear(event: MouseEvent<HTMLAnchorElement>) {
    // Without JS the link simply opens the full list.
    event.preventDefault();
    setText("");
    search("");
    inputRef.current?.focus();
  }

  return (
    <form
      role="search"
      action={SEARCH_PATH}
      onSubmit={handleSubmit}
      // The page dims stale results while this is set (group-has-* in CSS), so
      // the pending state needs no context or global store.
      data-pending={isPending ? "" : undefined}
      className="relative"
    >
      <label htmlFor={inputId} className="sr-only">
        {labels.label}
      </label>
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
      />
      <input
        ref={inputRef}
        id={inputId}
        type="search"
        name="q"
        value={text}
        onChange={handleChange}
        maxLength={maxLength}
        placeholder={labels.placeholder}
        autoComplete="off"
        enterKeyHint="search"
        // The browser's own clear button is hidden: ours is larger and also
        // updates the results.
        className="h-11 w-full rounded-lg border border-input bg-background pr-11 pl-10 text-field placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:appearance-none"
      />
      {text !== "" && (
        <Link
          href={SEARCH_PATH}
          onClick={handleClear}
          aria-label={labels.clear}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            "absolute top-0 right-0 text-muted-foreground",
          )}
        >
          <X aria-hidden />
        </Link>
      )}
    </form>
  );
}
