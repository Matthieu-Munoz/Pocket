"use client";
// A screen that stands in place of the app, fetched once the page has loaded:
// its gate is on every page, and most never show it. The gate hides the app
// by itself, so nothing of the budget shows while the screen is on its way,
// or can't come: then it says why, with _Réessayer_.
import { KEYS_COPY } from "@pocket/shared";
import { type ReactNode, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useLoaded } from "@/ui/subscriptions/use-loaded";
import { Button } from "./button";

export function LateScreen<T>({
  load,
  open,
  children,
}: {
  /** The same function at each render. */
  load: () => Promise<T>;
  open: boolean;
  children: (part: T) => ReactNode;
}) {
  const [round, setRound] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  // Asked for again when the screen opens, had it failed before.
  const part = useLoaded(load, `${round}-${open}`, (error) =>
    setFailed(apiErrorMessage(error)),
  );
  if (part) return children(part);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-(--z-gate) bg-surface text-on-surface">
      {failed ? (
        <div className="flex flex-col items-start gap-2 px-6 py-4">
          <p role="alert" className="text-body-large">
            {failed}
          </p>
          <Button
            variant="text"
            flush="start"
            onClick={() => {
              setFailed(null);
              setRound((n) => n + 1);
            }}
          >
            {KEYS_COPY.retry}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
