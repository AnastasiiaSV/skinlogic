"use client";

// Next.js: "use client" marks the server/client boundary. This file and what it
// imports go into the browser bundle. It is still rendered to HTML on the server
// first, then hydrated. It has to be a client component because a layout doesn't
// re-render on navigation, so only the browser knows the current path.

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

type NavLinkProps = {
  href: string;
  // Next.js: props that cross the boundary must be serializable. An icon
  // component is a function and can't cross; an already rendered <Icon /> can.
  children: ReactNode;
};

export function NavLink({ href, children }: NavLinkProps) {
  const pathname = usePathname();
  // The slash keeps /shelf from matching /shelfie.
  const isActive = pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      aria-current={isActive ? "page" : undefined}
      className="flex h-14 flex-col items-center justify-center gap-1 rounded-lg text-caption font-medium text-muted-foreground hover:text-foreground aria-[current=page]:text-primary md:h-11 md:flex-row md:gap-2 md:px-3 md:text-body"
    >
      {children}
    </Link>
  );
}
