// Shared by NavLink and its Suspense fallback in AppNav, so the link looks the
// same before and after the current path is known. A plain module, not part of
// nav-link.tsx: a Server Component importing a value from a "use client" file
// gets a client reference, not the string.
export const navLinkClassName =
  "flex h-14 flex-col items-center justify-center gap-1 rounded-lg text-caption font-medium text-muted-foreground hover:text-foreground aria-[current=page]:text-primary md:h-11 md:flex-row md:gap-2 md:px-3 md:text-body";
