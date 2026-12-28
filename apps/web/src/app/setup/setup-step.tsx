"use client";

import {
  flowStepLabel,
  monthInputWithRules,
  SETUP_FLOW,
  type SetupFlowStep,
  settingsBundle,
  setupBundle,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useLoadedBundle, useLocalToday } from "@/ui/plan/local-data";
import { useReloadGuard } from "./setup-draft";
import { STEP_HELP, STEP_TITLES } from "./setup-steps";
import { StepBar } from "./step-bar";
import { useStepMotion } from "./step-motion";
import { AccountsStep } from "./steps/accounts-step";
import { BeginStep } from "./steps/begin-step";
import { LinesStep } from "./steps/lines-step";
import { StartDayStep } from "./steps/start-day-step";

/**
 * One step of Premiers pas (`/setup/<step>`, one static route per step so an
 * unknown step is the router's real 404, not a not-found streamed with 200),
 * from the local store: the skeleton until it can be read.
 */
export function SetupStepPage({ step }: { step: SetupFlowStep }) {
  const today = useLocalToday();
  useReloadGuard();
  const data = useLoadedBundle(
    (state) => {
      const bundle = setupBundle(state, { today });
      return {
        ...bundle,
        restart: settingsBundle(state, { today }).restart !== null,
        // Step 3's bars and Plan's locked editor read the month.
        input:
          step === "lines"
            ? monthInputWithRules(state, bundle.rules, bundle.current)
            : null,
      };
    },
    [today, step],
  );
  const router = useRouter();

  // Never again once finished (setup.md § Entry points), but for the restart
  // of a first month set up before its start existed, which opens the last
  // step. Its _Commencer_ ends both, on this device or another: Home.
  const done = data !== null && data.settings.setupDoneAt !== null;
  const restart = done && step === "already" && data.restart;
  const away = done && !restart;
  useEffect(() => {
    if (away) router.replace("/");
  }, [away, router]);
  const showing = data !== null && !away;
  const motion = useStepMotion(SETUP_FLOW.indexOf(step), showing);
  if (!data || !showing) return <StepSkeleton />;

  const common = {
    today: data.today,
    current: data.current,
    rules: data.rules,
    accounts: data.accounts,
    pots: data.pots,
    groups: data.groups,
    lines: data.lines,
    overrides: data.overrides,
    defaultAccountId: data.settings.defaultAccountId,
  };

  // Next keeps the steps left mounted: each has an id of its own.
  const content = `contenu-${step}`;
  return (
    <div ref={motion.page} className="flex flex-1 flex-col">
      <a
        href={`#${content}`}
        className="sr-only z-(--z-gate) rounded-full bg-primary-container px-4 py-2.5 text-label-large text-on-primary-container focus:not-sr-only focus:fixed focus:start-2 focus:top-2"
      >
        Aller au contenu
      </a>
      <StepBar step={step} restart={restart} progress={motion.progress} />
      <div
        ref={motion.body}
        id={content}
        tabIndex={-1}
        className="flex flex-1 flex-col outline-none"
      >
        <h1 className="mx-1 mt-1.5 text-headline-small text-on-surface text-[1.5625rem]! leading-[1.9375rem]! [@media(max-width:22.5rem)]:text-[1.375rem]! [@media(max-width:22.5rem)]:leading-[1.6875rem]!">
          {restart ? null : (
            <span className="sr-only">{`${flowStepLabel(step)}, `}</span>
          )}
          {STEP_TITLES[step]}
        </h1>
        {step === "already" ? null : (
          <p className="mx-1 mt-1 mb-3.5 text-object-label-loose text-pencil leading-[1.3125rem]!">
            {STEP_HELP[step]}
          </p>
        )}
        {step === "start-day" ? (
          <StartDayStep
            today={data.today}
            startDay={
              data.hasRules
                ? (data.rules[data.rules.length - 1]?.startDay ?? 5)
                : 5
            }
          />
        ) : step === "accounts" ? (
          <AccountsStep {...common} />
        ) : step === "already" ? (
          <BeginStep today={data.today} restart={restart} />
        ) : data.input ? (
          <LinesStep {...common} input={data.input} />
        ) : null}
      </div>
    </div>
  );
}

function StepSkeleton() {
  return (
    <div aria-hidden data-skeleton="" className="flex flex-col gap-4">
      <div className="flex h-14 items-center px-9">
        <div className="h-1.5 w-full rounded-full bg-surface-container-high" />
      </div>
      <div className="mx-1 h-7 w-72 max-w-full rounded-small bg-surface-container-high" />
      <div className="mx-1 h-4 w-96 max-w-full rounded-small bg-surface-container-high" />
    </div>
  );
}
