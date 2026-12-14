"use client";

import { addMonths, monthOf, setupBundle } from "@pocket/shared";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useLoadedBundle, useLocalToday } from "@/ui/plan/local-data";
import { SetupProgress } from "@/ui/plan/setup-progress";
import { sinceSentence } from "./already";
import { Announce } from "./announce";
import {
  type SetupPhaseStep,
  STEP_TITLES,
  setupSteps,
  skippedAnnouncement,
  skippedSteps,
  stepLabel,
} from "./setup-steps";
import { AccountsStep } from "./steps/accounts-step";
import { AlreadyStep } from "./steps/already-step";
import { GroupsStep } from "./steps/groups-step";
import { LinesStep } from "./steps/lines-step";
import { PotsStep } from "./steps/pots-step";
import { StartDayStep } from "./steps/start-day-step";
import { SetupStepsProvider } from "./steps/step-frame";

/** Each step's one sentence of help (setup.md § Steps, 09-content § Setup). */
const STEP_HELP: Record<Exclude<SetupPhaseStep, "already">, string> = {
  "start-day": "Le jour où ta paie arrive, en général.",
  accounts:
    "Le solde affiché par ta banque maintenant. Pas besoin d’historique.",
  pots: "Une poche met de l’argent de côté pour un projet. Elle vit dans un compte épargne.",
  groups: "Coche ceux qui te servent. Tu pourras en ajouter d’autres.",
  lines: "Ce que tu prévois chaque mois\u00a0: paie, loyer, courses…",
};

/**
 * One step of Premiers pas (`/setup/<step>`, one static route per step so an
 * unknown step is the router's real 404, not a not-found streamed with 200),
 * from the local store: the skeleton until it can be read.
 */
export function SetupStepPage({ step }: { step: SetupPhaseStep }) {
  const today = useLocalToday();
  const data = useLoadedBundle(
    (state) => setupBundle(state, { today }),
    [today],
  );
  const router = useRouter();

  // Before step 1 is saved, the start day step 1 offers (the 5th).
  const rules = !data
    ? []
    : data.hasRules
      ? data.rules
      : [{ fromMonth: addMonths(monthOf(data.today), -1), startDay: 5 }];
  const steps = data ? setupSteps(data.today, rules) : [];
  // Never again once finished (setup.md § Entry points). Step 6 resumed on
  // the budget month's first day: nothing to record yet, step 5 is the last.
  const away = !data
    ? null
    : data.settings.setupDoneAt !== null
      ? "/"
      : steps.includes(step)
        ? null
        : "/setup/lines";
  useEffect(() => {
    if (away) router.replace(away);
  }, [away, router]);
  if (!data || away) return <StepSkeleton />;

  const index = steps.indexOf(step) + 1;
  const skipped = skippedSteps(step, data);
  const last = index === steps.length;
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
    <SetupStepsProvider steps={steps}>
      <div className="flex flex-col">
        <SetupProgress
          current={index}
          total={steps.length}
          skipped={skipped.map((s) => steps.indexOf(s) + 1)}
        />
        <h1 className="mt-8 text-headline-medium text-on-surface">
          <span className="sr-only">{`${stepLabel(step, steps)}, `}</span>
          {STEP_TITLES[step]}
        </h1>
        <p className="mt-2 text-body-medium text-on-surface-variant">
          {step === "already"
            ? sinceSentence(data.today, data.rules)
            : STEP_HELP[step]}
        </p>
        {last && skipped.length > 0 ? (
          <Announce text={skippedAnnouncement(skipped)} />
        ) : null}
        {/* On the plain surface: a form page, no card (setup.md § Web layout). */}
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
          ) : step === "lines" ? (
            <LinesStep {...common} />
          ) : (
            <AlreadyStep {...common} />
          )}
        </div>
      </div>
    </SetupStepsProvider>
  );
}

function StepSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-4">
      <div className="h-4 w-24 rounded-small bg-surface-container-high" />
      <div className="h-1 w-full rounded-full bg-surface-container-high" />
      <div className="mt-6 h-8 w-72 rounded-small bg-surface-container-high" />
      <div className="h-4 w-96 max-w-full rounded-small bg-surface-container-high" />
    </div>
  );
}
