"use client";
// The data-home screen, fetched once a page has loaded: the gate is on every
// page, and most never show it. The gate hides the app by itself, so nothing
// of the budget shows while the screen is on its way or can't come.
import { KEYS_COPY } from "@pocket/shared";
import { type ComponentProps, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useLoaded } from "@/ui/subscriptions/use-loaded";
import { Button } from "@/ui/system/button";
import type { DataHome } from "./data-home";

const load = () => import("./data-home");

export function LateDataHome(props: ComponentProps<typeof DataHome>) {
  const { open } = props;
  const [round, setRound] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  // Asked for again when the screen opens, had it failed before.
  const part = useLoaded(load, `${round}-${open}`, (error) =>
    setFailed(apiErrorMessage(error)),
  );
  if (part) return <part.DataHome {...props} />;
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
