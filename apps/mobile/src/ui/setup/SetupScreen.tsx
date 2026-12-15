// Premiers pas on Android (setup.md § Android layout): one step per screen,
// `/setup/[step]`, read from the local store and written by commands, offline
// too (local-first plan, Task RMP1). The top
// app bar has `arrow_back` to the previous step from step 2 and `close` to
// leave setup; the system back does the same (step 1: leaves). A step setup
// doesn't run today, or an unknown one, goes to the resume step; a finished
// setup goes Home. Until the store is open the screen is blank; a store that
// couldn't open says so, with _Réessayer_.
import { budgetMonthOf, type PlanContext } from "@pocket/shared";
import { router } from "expo-router";
import { useEffect, useMemo } from "react";
import { AccessibilityInfo, BackHandler } from "react-native";
import { deviceToday } from "@/data/today";
import { PLAN_COPY } from "../plan/copy";
import { buildPlanContext } from "../plan/plan-data";
import {
  localApi as api,
  retryOpen,
  usePocketData,
} from "../plan/pocket-store";
import { EmptyState } from "../pocket/EmptyState";
import { Button } from "../system/Button";
import { IconButton } from "../system/IconButton";
import { Screen } from "../system/Screen";
import { sinceSentence } from "./already";
import { SETUP_COPY as C, STEP_HELP } from "./copy";
import { leaveSetup, type SetupContextValue, SetupProvider } from "./frame";
import { closeTarget, rulesForSetup, setupStateOf, stepGuard } from "./route";
import {
  nextStep,
  previousStep,
  type SetupPhaseStep,
  setupSteps,
  skippedAnnouncement,
  skippedSteps,
} from "./steps";
import { AccountsStep } from "./steps/AccountsStep";
import { AlreadyStep } from "./steps/AlreadyStep";
import { GroupsStep } from "./steps/GroupsStep";
import { LinesStep } from "./steps/LinesStep";
import { PotsStep } from "./steps/PotsStep";
import { StartDayStep } from "./steps/StartDayStep";

export function SetupScreen({ param }: { param: string | undefined }) {
  const today = deviceToday();
  const { data, failed } = usePocketData(today);
  const rules = useMemo(
    () => rulesForSetup(data?.rules ?? [], today),
    [data?.rules, today],
  );
  const steps = useMemo(() => setupSteps(today, rules), [today, rules]);
  const state = data ? setupStateOf(data.settings) : null;
  const guard = state ? stepGuard(param, state, steps) : null;
  const step = guard && "show" in guard ? guard.show : null;
  const previous = step ? previousStep(step, steps) : null;

  const redirect = guard && "redirect" in guard ? guard.redirect : null;
  useEffect(() => {
    if (redirect === null) return;
    if (redirect.startsWith("/setup/"))
      router.replace(redirect as `/setup/${string}`);
    else leaveSetup(redirect);
  }, [redirect]);

  const close = () => {
    const target = state ? closeTarget(state) : null;
    if (target?.patch) {
      // Left before step 1 is saved: launch stops opening setup.
      api.setupPatch({ body: target.patch }).catch(() => {});
    }
    leaveSetup(target?.to ?? "/plan");
  };
  const back = () =>
    previous ? router.replace(`/setup/${previous}`) : close();

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  });

  // Skipped steps are announced on the last step (setup.md § Accessibility).
  const skippedNow = step && data ? skippedSteps(step, data) : [];
  const announce =
    step && nextStep(step, steps) === null && skippedNow.length > 0
      ? skippedAnnouncement(skippedNow)
      : null;
  useEffect(() => {
    if (announce) AccessibilityInfo.announceForAccessibility(announce);
  }, [announce]);

  const closeButton = (
    <IconButton icon="close" label={C.close} onPress={close} />
  );

  if (!data || !state) {
    return (
      <Screen actions={closeButton}>
        {failed ? (
          <EmptyState
            icon="error"
            title={PLAN_COPY.storeFailed}
            action={
              <Button
                variant="text"
                label={PLAN_COPY.retry}
                onPress={retryOpen}
              />
            }
          />
        ) : null}
      </Screen>
    );
  }
  if (!step) return <Screen actions={closeButton} />;

  const ctx: PlanContext = {
    ...buildPlanContext(
      {
        rules,
        groups: data.groups,
        lines: data.lines,
        overrides: data.overrides,
        setupDone: false,
      },
      today,
    ),
    rules,
    accounts: data.accounts,
  };
  const value: SetupContextValue = {
    step,
    steps,
    data,
    today,
    rules,
    current: budgetMonthOf(today, rules),
    ctx,
    help: step === "already" ? sinceSentence(today, rules) : STEP_HELP[step],
    skipped: skippedNow.map((s) => steps.indexOf(s) + 1),
  };
  return (
    <SetupProvider value={value}>
      <Screen onBack={previous ? back : undefined} actions={closeButton}>
        <StepContent key={step} step={step} />
      </Screen>
    </SetupProvider>
  );
}

function StepContent({ step }: { step: SetupPhaseStep }) {
  switch (step) {
    case "start-day":
      return <StartDayStep />;
    case "accounts":
      return <AccountsStep />;
    case "pots":
      return <PotsStep />;
    case "groups":
      return <GroupsStep />;
    case "lines":
      return <LinesStep />;
    case "already":
      return <AlreadyStep />;
  }
}
