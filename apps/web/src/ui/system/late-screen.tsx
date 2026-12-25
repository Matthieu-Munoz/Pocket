"use client";
// A screen that stands in place of the app, fetched once the page has loaded:
// its gate is on every page, and most never show it. The gate hides the app
// by itself, so nothing of the budget shows while the screen is on its way,
// or can't come: it says why, with _Réessayer_; or, the server answering, its
// file went with an earlier version of the app, and only the page loaded anew
// has it.
import { KEYS_COPY } from "@pocket/shared";
import { type ReactNode, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { answered } from "@/ui/pocket/use-online";
import { useLoaded } from "@/ui/subscriptions/use-loaded";
import { Button } from "./button";

export const UPDATED = "Pocket a changé de version. Recharge la page.";
export const RELOAD = "Recharger";

/** Online, so a file that didn't come is gone. */
export const serverAnswers = () =>
  fetch("/api/health", { cache: "no-store" }).then(
    (res) => answered(res.status),
    () => false,
  );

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
  const [failed, setFailed] = useState<{ why: string; gone: boolean } | null>(
    null,
  );
  // Asked for again when the screen opens, had it failed before.
  const part = useLoaded(load, `${round}-${open}`, (error) => {
    void serverAnswers().then((gone) =>
      setFailed({ why: apiErrorMessage(error), gone }),
    );
  });
  if (part) return children(part);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-(--z-gate) bg-surface text-on-surface">
      {failed ? (
        <div className="flex flex-col items-start gap-2 px-6 py-4">
          <p role="alert" className="text-body-large">
            {failed.gone ? UPDATED : failed.why}
          </p>
          <Button
            variant="text"
            flush="start"
            onClick={() => {
              if (failed.gone) return window.location.reload();
              setFailed(null);
              setRound((n) => n + 1);
            }}
          >
            {failed.gone ? RELOAD : KEYS_COPY.retry}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
