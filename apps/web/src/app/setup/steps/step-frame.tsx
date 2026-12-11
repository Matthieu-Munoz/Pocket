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
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { FormError } from "@/ui/plan/form-feedback";
import { Button, buttonClasses } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { useKeyboardInset } from "@/ui/system/dialog";
import {
  nextStep,
  previousStep,
  SETUP_PHASE_STEPS,
  type SetupPhaseStep,
} from "../setup-steps";

/** The steps setup runs today (`setupSteps`: five on the month's first day). */
const StepsContext =
  createContext<readonly SetupPhaseStep[]>(SETUP_PHASE_STEPS);

export function SetupStepsProvider({
  steps,
  children,
}: {
  steps: readonly SetupPhaseStep[];
  children: ReactNode;
}) {
  return <StepsContext value={steps}>{children}</StepsContext>;
}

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
 * next step (`PATCH setup`) and opens it; the last step (_Commencer_)
 * finishes setup and opens Home. A failed save keeps the step and its values, and its message
 * shows at the top of the step with _Réessayer_ (R13): render `errorBox`
 * above the step's fields.
 */
export function useSetupNav(step: SetupPhaseStep) {
  const router = useRouter();
  const steps = useContext(StepsContext);
  const [busy, setBusy] = useState<"continue" | "skip" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const last = useRef<() => void>(() => {});

  const fail = useCallback((failure: unknown) => {
    setError(apiErrorMessage(failure));
  }, []);

  const advance = useCallback(
    async (kind: "continue" | "skip", save?: () => Promise<unknown>) => {
      if (busy) return;
      last.current = () => void advance(kind, save);
      setBusy(kind);
      setError(null);
      try {
        if (save && (await save()) === false) return;
        const next = nextStep(step, steps);
        if (next) {
          await api.setupPatch({ body: { step: next } });
          router.push(`/setup/${next}`);
        } else {
          await api.setupPatch({ body: { done: true } });
          router.push("/");
        }
        router.refresh();
      } catch (error) {
        fail(error);
      } finally {
        setBusy(null);
      }
    },
    [busy, step, steps, router, fail],
  );

  const errorBox = <FormError message={error} onRetry={() => last.current()} />;

  return { busy, advance, fail, router, errorBox };
}

/**
 * The buttons at the bottom of a step (setup.md § Web layout): _Retour_ from
 * step 2, _Passer_ where the step is optional, _Continuer_ (on the last step,
 * _Commencer_). At the bottom of the content, not sticky, except with
 * `pinned` (steps 5 and 6): `before` (the Result strip) and the buttons stay
 * at the window's bottom while the step scrolls under them, above the
 * on-screen keyboard.
 */
export function StepButtons({
  step,
  busy,
  onContinue,
  onSkip,
  continueDisabled = false,
  before,
  pinned = false,
}: {
  step: SetupPhaseStep;
  busy: "continue" | "skip" | null;
  onContinue: () => void;
  onSkip?: () => void;
  continueDisabled?: boolean;
  /** Above the buttons (step 5's margin, step 6's _Reste à dépenser_). */
  before?: ReactNode;
  /** Pinned to the window's bottom with `before` (steps 5 and 6). */
  pinned?: boolean;
}) {
  const steps = useContext(StepsContext);
  const back = previousStep(step, steps);
  const last = nextStep(step, steps) === null;
  const ref = useRef<HTMLDivElement>(null);
  useKeyboardInset(ref, pinned);
  return (
    <div
      ref={ref}
      data-pinned={pinned ? "" : undefined}
      className={
        pinned
          ? "sticky bottom-[var(--keyboard-inset,0px)] z-10 -mx-4 mt-10 flex flex-col border-divider border-t bg-surface px-4 pb-4 medium:-mx-6 medium:px-6 expanded:-mx-8 expanded:px-8"
          : "mt-10 flex flex-col gap-4"
      }
    >
      {before}
      <div
        className={cx(pinned && "mt-2", "flex flex-wrap items-center gap-2")}
      >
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
          {last ? "Commencer" : "Continuer"}
        </Button>
      </div>
    </div>
  );
}
