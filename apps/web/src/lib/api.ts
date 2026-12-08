// The typed API client for Client Components, and what to do with its errors.
// Same-origin calls: the browser sends the `pocket_session` cookie.
import { ApiError, createApiClient, ERROR_MESSAGES } from "@pocket/shared";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { loginHref } from "@/app/login/next-path";

export const api = createApiClient({ baseUrl: "" });

export type ApiErrorOutcome = { redirect: string } | { message: string };

/** A 401 goes to login (then back here); anything else is a French message to show. */
export function apiErrorOutcome(
  error: unknown,
  currentPath: string,
): ApiErrorOutcome {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return { redirect: loginHref(currentPath, { expired: true }) };
    }
    return { message: error.message };
  }
  return { message: ERROR_MESSAGES.network };
}

/**
 * For Client Components that call `api`: returns a handler that sends a 401
 * to `/login?next=<current path>&expired=1` (and returns null), or returns
 * the message to show for any other error.
 */
export function useApiErrorHandler(): (error: unknown) => string | null {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  return useCallback(
    (error: unknown) => {
      const outcome = apiErrorOutcome(
        error,
        search ? `${pathname}?${search}` : pathname,
      );
      if ("redirect" in outcome) {
        router.replace(outcome.redirect);
        return null;
      }
      return outcome.message;
    },
    [router, pathname, search],
  );
}
