import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { loadPlanData } from "@/app/(app)/plan/load-plan";
import { SetupProgress } from "@/ui/plan/setup-progress";
import { Announce } from "../announce";
import {
  isPhaseStep,
  SETUP_PHASE_STEPS,
  type SetupPhaseStep,
  STEP_TITLES,
  skippedAnnouncement,
  skippedSteps,
  stepLabel,
} from "../setup-steps";
import { AccountsStep } from "../steps/accounts-step";
import { GroupsStep } from "../steps/groups-step";
import { LinesStep } from "../steps/lines-step";
import { PotsStep } from "../steps/pots-step";
import { StartDayStep } from "../steps/start-day-step";

/** Each step's one sentence of help (setup.md § Steps, 09-content § Setup). */
const STEP_HELP: Record<SetupPhaseStep, string> = {
  "start-day": "Le jour où ta paie arrive, en général.",
  accounts:
    "Le solde affiché par ta banque maintenant. Pas besoin d’historique.",
  pots: "Une poche met de l’argent de côté pour un projet. Elle vit dans un compte épargne.",
  groups: "Coche ceux qui te servent. Tu pourras en ajouter d’autres.",
  lines: "Ce que tu prévois chaque mois\u00a0: paie, loyer, courses…",
};

/** `/setup/[step]`: one step of Premiers pas (steps 1 to 5 in Phase 1). */
export default function SetupStepPage({ params }: PageProps<"/setup/[step]">) {
  return (
    <Suspense fallback={<StepSkeleton />}>
      <SetupStepContent params={params} />
    </Suspense>
  );
}

async function SetupStepContent({
  params,
}: {
  params: PageProps<"/setup/[step]">["params"];
}) {
  const { step } = await params;
  if (!isPhaseStep(step)) notFound();
  const data = await loadPlanData();
  // Never again once finished (setup.md § Entry points).
  if (data.settings.setupDoneAt !== null) redirect("/plan");

  const index = SETUP_PHASE_STEPS.indexOf(step) + 1;
  const skipped = skippedSteps(step, data);
  const last = index === SETUP_PHASE_STEPS.length;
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
    <div className="flex flex-col">
      <SetupProgress
        current={index}
        total={SETUP_PHASE_STEPS.length}
        skipped={skipped.map((s) => SETUP_PHASE_STEPS.indexOf(s) + 1)}
      />
      <h1 className="mt-8 text-headline-medium text-on-surface">
        <span className="sr-only">{`${stepLabel(step)}, `}</span>
        {STEP_TITLES[step]}
      </h1>
      <p className="mt-2 text-body-medium text-on-surface-variant">
        {STEP_HELP[step]}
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
        ) : (
          <LinesStep {...common} />
        )}
      </div>
    </div>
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
