"use client";

import { redirect, usePathname, useSearchParams } from "next/navigation";
import { loginHref } from "@/app/login/next-path";

/**
 * Sends the user to `/login?next=<this page>&expired=1`. Rendered by the app
 * layout when the session cookie no longer matches a live session: only the
 * client knows the current path inside a layout.
 */
export function RedirectToLogin(): never {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  return redirect(
    loginHref(search ? `${pathname}?${search}` : pathname, { expired: true }),
  );
}
