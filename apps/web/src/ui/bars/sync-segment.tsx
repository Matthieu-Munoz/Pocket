"use client";

import type { ReactNode } from "react";
import { useSyncSheet } from "@/ui/pocket/sync-sheet-host";

/**
 * The range line's sync words (_3 non envoyées_): pressed, they open what
 * waits (`SyncSheet`) when something does; text otherwise.
 */
export function SyncSegment({
  said = false,
  children,
}: {
  /** The name beside it says them already: as text, they are for the eye. */
  said?: boolean;
  children: ReactNode;
}) {
  const open = useSyncSheet();
  if (!open) return said ? <span aria-hidden>{children}</span> : children;
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={(event) => {
        // The heading around it opens the months.
        event.stopPropagation();
        open();
      }}
      className="relative rounded-small after:absolute after:-inset-x-1.5 after:-inset-y-2 hover:underline"
    >
      {children}
    </button>
  );
}
