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
  SetupFlowStep,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useRun } from "@/ui/plan/local-data";
import { Button } from "@/ui/system/button";
import { useKeyboardInset } from "@/ui/system/dialog";
import { FormError } from "@/ui/system/form-feedback";
import { nextStep } from "../setup-steps";
import { usePinnedBar } from "./use-pinned-bar";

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
 * next step (`PATCH setup`) and opens it; the last step's own save
 * (`month.begin`) finishes setup, and the page then leaves for Home by
 * itself (`SetupStepPage`). A failed save keeps the step and its values, and its message
 * shows at the top of the step with _Réessayer_ (R13): render `errorBox`
 * above the step's fields. `done` runs once the next step is stored too, before
 * it opens: what a retry of `save` needs is let go there, not in `save`.
 */
export function useSetupNav(step: SetupFlowStep) {
  const router = useRouter();
  const run = useRun();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const last = useRef<() => void>(() => {});
  // Retry holds an earlier render’s callback. Guard the write synchronously.
  const advancing = useRef(false);

  const fail = useCallback((failure: unknown) => {
    setError(apiErrorMessage(failure));
  }, []);

  /** One press's writes: a failure is said above the step, with _Réessayer_. */
  const attempt = useCallback(
    async (work: () => Promise<unknown>) => {
      if (advancing.current) return;
      advancing.current = true;
      last.current = () => void attempt(work);
      setError(null);
      try {
        await work();
      } catch (error) {
        fail(error);
      } finally {
        advancing.current = false;
      }
    },
    [fail],
  );

  const advance = useCallback(
    (save?: () => Promise<unknown>, done?: () => void) =>
      attempt(async () => {
        setBusy(true);
        try {
          if (save && (await save()) === false) return;
          const next = nextStep(step);
          if (!next) return;
          await run({ type: "setup.patch", body: { step: next } });
          done?.();
          router.push(`/setup/${next}`);
        } finally {
          setBusy(false);
        }
      }),
    [step, router, run, attempt],
  );

  const errorBox = <FormError message={error} onRetry={() => last.current()} />;

  return { busy, advance, attempt, fail, router, errorBox };
}

/**
 * _Continuer_ pressed: with something `missing` the step stays and says what
 * (patterns § The save button); otherwise it goes on.
 */
export function pressContinue(
  missing: string | null,
  go: () => void,
  tell: (told: true) => void,
): void {
  if (missing === null) go();
  else tell(true);
}

/**
 * A step's foot (onboarding design § Setup): `before` (the pinned figure of
 * steps 3 and 4) and the one button, at the window's bottom while the step
 * scrolls under them, above the on-screen keyboard. Going back and leaving
 * are in the bar.
 */
export function StepButtons({
  busy,
  onContinue,
  missing = null,
  continueLabel = "Continuer",
  before,
}: {
  busy: boolean;
  onContinue: () => void;
  /** What the step still needs; said above the button once it is pressed. */
  missing?: string | null;
  /** The last step's: _Commencer_, _Repartir d’aujourd’hui_. */
  continueLabel?: string;
  /** Above the button (step 3's margin, step 4's _Reste à dépenser_). */
  before?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useKeyboardInset(ref, true);
  usePinnedBar(ref);
  const [told, setTold] = useState(false);
  return (
    <>
      <div aria-hidden className="min-h-5 flex-1" />
      <div
        ref={ref}
        data-pinned=""
        className={`sticky bottom-[var(--keyboard-inset,0px)] z-(--z-sticky) -mx-4 flex flex-col bg-(--setup-page) px-4${before ? " border-rule border-t" : ""}`}
      >
        {before}
        <FormError message={told ? missing : null} />
        <div className="flex min-h-21 items-center justify-end pt-2.5 pb-4.5">
          <Button
            size="medium"
            className="font-[550]! narrow:h-12!"
            loading={busy}
            onClick={() => pressContinue(missing, onContinue, setTold)}
          >
            {continueLabel}
          </Button>
        </div>
      </div>
    </>
  );
}
