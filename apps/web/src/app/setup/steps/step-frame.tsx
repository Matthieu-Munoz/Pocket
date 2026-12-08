"use client";

import type {
  AccountWithBalance,
  Group,
  Id,
  IsoDate,
  Line,
  LineOverride,
  MonthKey,
  MonthStartRule,
  PotWithBalance,
} from "@pocket/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useState } from "react";
import { api, useApiErrorHandler } from "@/lib/api";
import { Button, buttonClasses } from "@/ui/system/button";
import { useSnackbar } from "@/ui/system/snackbar";
import { nextStep, previousStep, type SetupPhaseStep } from "../setup-steps";

/** What every step after the first reads (server-loaded by the page). */
export type StepData = {
  today: IsoDate;
  current: MonthKey;
  rules: MonthStartRule[];
  accounts: AccountWithBalance[];
  pots: PotWithBalance[];
  groups: Group[];
  lines: Line[];
  overrides: LineOverride[];
  defaultAccountId: Id | null;
};

/**
 * Moving between steps: _Continuer_ runs the step's save, then stores the
 * next step (`PATCH setup`) and opens it; the last step finishes setup and
 * opens Plan. A failed save keeps the step and its values.
 */
export function useSetupNav(step: SetupPhaseStep) {
  const router = useRouter();
  const snackbar = useSnackbar();
  const handleError = useApiErrorHandler();
  const [busy, setBusy] = useState<"continue" | "skip" | null>(null);

  const fail = useCallback(
    (error: unknown) => {
      const message = handleError(error);
      if (message) snackbar.show(message);
    },
    [handleError, snackbar],
  );

  const advance = useCallback(
    async (kind: "continue" | "skip", save?: () => Promise<unknown>) => {
      if (busy) return;
      setBusy(kind);
      try {
        if (save && (await save()) === false) return;
        const next = nextStep(step);
        if (next) {
          await api.setupPatch({ body: { step: next } });
          router.push(`/setup/${next}`);
        } else {
          await api.setupPatch({ body: { done: true } });
          router.push("/plan");
        }
        router.refresh();
      } catch (error) {
        fail(error);
      } finally {
        setBusy(null);
      }
    },
    [busy, step, router, fail],
  );

  return { busy, advance, fail, router };
}

/**
 * The buttons at the bottom of a step (setup.md § Web layout, not sticky):
 * _Retour_ from step 2, _Passer_ where the step is optional, _Continuer_.
 */
export function StepButtons({
  step,
  busy,
  onContinue,
  onSkip,
  continueDisabled = false,
  before,
}: {
  step: SetupPhaseStep;
  busy: "continue" | "skip" | null;
  onContinue: () => void;
  onSkip?: () => void;
  continueDisabled?: boolean;
  /** Above the buttons (step 5's margin). */
  before?: ReactNode;
}) {
  const back = previousStep(step);
  return (
    <div className="mt-10 flex flex-col gap-4">
      {before}
      <div className="flex flex-wrap items-center gap-2">
        {back ? (
          <Link
            href={`/setup/${back}`}
            className={buttonClasses({ variant: "text" })}
          >
            Retour
          </Link>
        ) : null}
        <span className="flex-1" />
        {onSkip ? (
          <Button
            variant="text"
            writes
            loading={busy === "skip"}
            onClick={onSkip}
          >
            Passer
          </Button>
        ) : null}
        <Button
          writes
          loading={busy === "continue"}
          disabled={continueDisabled}
          onClick={onContinue}
        >
          Continuer
        </Button>
      </div>
    </div>
  );
}
