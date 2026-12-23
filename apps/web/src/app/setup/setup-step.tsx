"use client";

import {
  monthInputWithRules,
  settingsBundle,
  setupBundle,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useLoadedBundle, useLocalToday } from "@/ui/plan/local-data";
import { SetupProgress } from "@/ui/plan/setup-progress";
import { cx } from "@/ui/system/cx";
import { Announce } from "./announce";
import { useReloadGuard } from "./setup-draft";
import {
  SETUP_PHASE_STEPS,
  type SetupPhaseStep,
  STEP_HELP,
  STEP_TITLES,
  skippedAnnouncement,
  skippedSteps,
  stepLabel,
  stepRedirect,
} from "./setup-steps";
import { useStepMotion } from "./step-motion";
import { AccountsStep } from "./steps/accounts-step";
import { BeginStep } from "./steps/begin-step";
import { GroupsStep } from "./steps/groups-step";
import { LinesStep } from "./steps/lines-step";
import { PotsStep } from "./steps/pots-step";
import { StartDayStep } from "./steps/start-day-step";

/**
 * One step of Premiers pas (`/setup/<step>`, one static route per step so an
 * unknown step is the router's real 404, not a not-found streamed with 200),
 * from the local store: the skeleton until it can be read.
 */
export function SetupStepPage({ step }: { step: SetupPhaseStep }) {
  const today = useLocalToday();
  useReloadGuard();
  const data = useLoadedBundle(
    (state) => {
      const bundle = setupBundle(state, { today });
      return {
        ...bundle,
        restart: settingsBundle(state, { today }).restart !== null,
        // Step 5's editor is Plan's locked one, which reads the month.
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
  const elsewhere = data && !away ? stepRedirect(step, data.groups) : null;
  useEffect(() => {
    if (away) router.replace("/");
    else if (elsewhere) router.replace(elsewhere);
  }, [away, elsewhere, router]);
  const showing = data !== null && !away && !elsewhere;
  const motion = useStepMotion(SETUP_PHASE_STEPS.indexOf(step), showing);
  if (!data || !showing) return <StepSkeleton />;

  const skipped = restart ? [] : skippedSteps(step, data);
  const last = step === SETUP_PHASE_STEPS.at(-1);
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

  return (
    <div ref={motion.page} className="flex flex-col">
      {restart ? null : (
        <div ref={motion.progress}>
          <SetupProgress
            current={SETUP_PHASE_STEPS.indexOf(step) + 1}
            total={SETUP_PHASE_STEPS.length}
            skipped={skipped.map((s) => SETUP_PHASE_STEPS.indexOf(s) + 1)}
          />
        </div>
      )}
      <div ref={motion.body} className="flex flex-col">
        <h1
          className={cx(
            "text-headline-medium text-on-surface",
            !restart && "mt-8",
          )}
        >
          {restart ? null : (
            <span className="sr-only">{`${stepLabel(step)}, `}</span>
          )}
          {STEP_TITLES[step]}
        </h1>
        {step === "already" ? null : (
          <p className="mt-2 text-body-medium text-on-surface-variant">
            {STEP_HELP[step]}
          </p>
        )}
        {last && skipped.length > 0 ? (
          <Announce text={skippedAnnouncement(skipped)} />
        ) : null}
        {/* On the plain surface: a form page, no card (setup.md § Web layout). */}
        {step === "already" ? (
          <BeginStep today={data.today} restart={restart} />
        ) : (
          <div className="mt-6 flex flex-col">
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
            ) : step === "pots" ? (
              <PotsStep {...common} />
            ) : step === "groups" ? (
              <GroupsStep {...common} />
            ) : data.input ? (
              <LinesStep {...common} input={data.input} />
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

function StepSkeleton() {
  return (
    <div aria-hidden data-skeleton="" className="flex flex-col gap-4">
      <div className="h-4 w-24 rounded-small bg-surface-container-high" />
      <div className="h-1 w-full rounded-full bg-surface-container-high" />
      <div className="mt-6 h-8 w-72 rounded-small bg-surface-container-high" />
      <div className="h-4 w-96 max-w-full rounded-small bg-surface-container-high" />
    </div>
  );
}
