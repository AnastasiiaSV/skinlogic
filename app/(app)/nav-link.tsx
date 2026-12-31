"use client";

// Next.js: "use client" marks the server/client boundary. This file and what it
// imports go into the browser bundle. It is still rendered to HTML on the server
// first, then hydrated. It has to be a client component because a layout doesn't
// re-render on navigation, so only the browser knows the current path.

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { navLinkClassName } from "./nav-link-class";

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
      className={navLinkClassName}
    >
      {children}
    </Link>
  );
}
