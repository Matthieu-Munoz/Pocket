"use client";
import { type Id, idSchema } from "@pocket/shared";
import { useLayoutEffect, useState } from "react";

export const MALFORMED = Symbol("malformed");

/**
 * The id of the detail this page is for, from the URL's `param`; null while
 * it has none. Next keeps a page it leaves, hidden, and `useParams` then says
 * what another page is for: layout effects don't run there, so this one keeps
 * its own, and what was typed in it.
 */
export function useRouteId(param: unknown): Id | null | typeof MALFORMED {
  const [asked, setAsked] = useState(param);
  useLayoutEffect(() => {
    if (param !== undefined) setAsked(param);
  }, [param]);
  if (asked === undefined) return null;
  const id = idSchema.safeParse(asked);
  return id.success ? id.data : MALFORMED;
}
