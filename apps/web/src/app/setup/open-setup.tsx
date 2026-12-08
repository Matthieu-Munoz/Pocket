"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Opens Premiers pas (setup.md § Entry points). The app layout renders it,
 * with the page hidden, for an account whose setup hasn't begun. It navigates
 * once mounted rather than throwing a redirect while rendering: a throw after
 * the shell has streamed stops `next dev` from validating the route.
 */
export function OpenSetup({ href }: { href: string }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(href);
  }, [router, href]);
  return null;
}
