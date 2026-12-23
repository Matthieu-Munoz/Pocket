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
import { type ReactNode, useCallback, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useRun } from "@/ui/plan/local-data";
import { Button, buttonClasses } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { useKeyboardInset } from "@/ui/system/dialog";
import { FormError } from "@/ui/system/form-feedback";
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
 * next step (`PATCH setup`) and opens it; the last step's own save
 * (`month.begin`) finishes setup, and the page then leaves for Home by
 * itself (`SetupStepPage`). A failed save keeps the step and its values, and its message
 * shows at the top of the step with _Réessayer_ (R13): render `errorBox`
 * above the step's fields. `done` runs once the next step is stored too, before
 * it opens: what a retry of `save` needs is let go there, not in `save`.
 */
export function useSetupNav(step: SetupPhaseStep) {
  const router = useRouter();
  const run = useRun();
  const [busy, setBusy] = useState<"continue" | "skip" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const last = useRef<() => void>(() => {});
  // Retry holds an earlier render’s callback. Guard the write synchronously.
  const advancing = useRef(false);

  const fail = useCallback((failure: unknown) => {
    setError(apiErrorMessage(failure));
  }, []);

  const advance = useCallback(
    async (
      kind: "continue" | "skip",
      save?: () => Promise<unknown>,
      done?: () => void,
    ) => {
      if (advancing.current) return;
      advancing.current = true;
      last.current = () => void advance(kind, save, done);
      setBusy(kind);
      setError(null);
      try {
        if (save && (await save()) === false) return;
        const next = nextStep(step);
        if (next) {
          await run({ type: "setup.patch", body: { step: next } });
          done?.();
          router.push(`/setup/${next}`);
        }
      } catch (error) {
        fail(error);
      } finally {
        advancing.current = false;
        setBusy(null);
      }
    },
    [step, router, run, fail],
  );

  const errorBox = <FormError message={error} onRetry={() => last.current()} />;

  return { busy, advance, fail, router, errorBox };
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
 * The buttons at the bottom of a step (setup.md § Web layout): _Retour_ from
 * step 2, _Passer_ where the step is optional, _Continuer_ (on the last step,
 * `continueLabel`). At the bottom of the content, not sticky, except with
 * `pinned` (steps 5 and 6): `before` (the Result strip) and the buttons stay
 * at the window's bottom while the step scrolls under them, above the
 * on-screen keyboard.
 */
export function StepButtons({
  step,
  busy,
  onContinue,
  onSkip,
  missing = null,
  continueLabel = "Continuer",
  backHref,
  before,
  pinned = false,
}: {
  step: SetupPhaseStep;
  busy: "continue" | "skip" | null;
  onContinue: () => void;
  onSkip?: () => void;
  /** What the step still needs; said above the buttons once _Continuer_ is pressed. */
  missing?: string | null;
  /** The last step's: _Commencer_, _Repartir d’aujourd’hui_. */
  continueLabel?: string;
  /** _Retour_'s page, when it isn't the step before (the restart). */
  backHref?: string;
  /** Above the buttons (step 5's margin, step 6's _Reste à dépenser_). */
  before?: ReactNode;
  /** Pinned to the window's bottom with `before` (steps 5 and 6). */
  pinned?: boolean;
}) {
  const previous = previousStep(step);
  const back = backHref ?? (previous ? `/setup/${previous}` : null);
  const ref = useRef<HTMLDivElement>(null);
  useKeyboardInset(ref, pinned);
  const [told, setTold] = useState(false);
  const error = <FormError message={told ? missing : null} />;
  return (
    <div
      ref={ref}
      data-pinned={pinned ? "" : undefined}
      className={
        pinned
          ? "sticky bottom-[var(--keyboard-inset,0px)] z-(--z-sticky) -mx-4 mt-10 flex flex-col border-divider border-t bg-surface px-4 pb-4 medium:-mx-6 medium:px-6 expanded:-mx-8 expanded:px-8"
          : "mt-10 flex flex-col gap-4"
      }
    >
      {before}
      {pinned ? (
        error
      ) : (
        // The column's gap opens with the error, not before it.
        <div className="-mb-4 [&_[role=alert]]:mb-6">{error}</div>
      )}
      <div
        className={cx(pinned && "mt-2", "flex flex-wrap items-center gap-2")}
      >
        {back ? (
          <Link
            href={back}
            className={buttonClasses({ variant: "text", flush: "start" })}
          >
            Retour
          </Link>
        ) : null}
        <span className="flex-1" />
        {onSkip ? (
          <Button variant="text" loading={busy === "skip"} onClick={onSkip}>
            Passer
          </Button>
        ) : null}
        <Button
          loading={busy === "continue"}
          onClick={() => pressContinue(missing, onContinue, setTold)}
        >
          {continueLabel}
        </Button>
      </div>
    </div>
  );
}
