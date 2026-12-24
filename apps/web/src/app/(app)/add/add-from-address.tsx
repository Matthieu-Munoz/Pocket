"use client";

import { AddSkeleton } from "@/ui/add/add-skeleton";
import { useAddress } from "@/ui/pocket/use-address";
import { AddOnQuery } from "./add-query";

/**
 * `/add` for its address, read in the browser: nothing waits for the server,
 * so the prefetched dialog opens while offline (local-first: the save lands
 * in this browser), and the server never gets what Add opens on.
 */
export function AddFromAddress({
  container,
}: {
  container: "dialog" | "page";
}) {
  const address = useAddress("/add");
  // The dialog comes with its address read, before it is painted.
  if (!address) return container === "page" ? <AddSkeleton /> : null;
  return (
    <AddOnQuery
      query={Object.fromEntries(address.params)}
      container={container}
    />
  );
}
