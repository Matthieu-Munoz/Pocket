"use client";

import { useSearchParams } from "next/navigation";
import { AddOnQuery } from "./add-query";

/**
 * `/add` from inside the app, its query read in the browser: nothing in
 * the intercepted route waits for the server, so the prefetched route
 * opens Add while offline (local-first: the save lands in this browser).
 */
export function AddDialogRoute() {
  const search = useSearchParams();
  const query: Record<string, string | string[] | undefined> = {};
  for (const key of new Set(search.keys())) {
    const all = search.getAll(key);
    query[key] = all.length > 1 ? all : all[0];
  }
  return <AddOnQuery query={query} container="dialog" />;
}
