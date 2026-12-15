// Premiers pas on Android (setup.md § Android layout): one step per screen,
// `/setup/[step]`, read from the local store and written by commands, offline
// too (local-first plan, Task RMP1). The top
// app bar has `arrow_back` to the previous step from step 2 and `close` to
// leave setup; the system back does the same (step 1: leaves). An
// unknown step goes to the resume step; a finished setup goes Home. Until the store is open the screen is blank; a store that
// couldn't open says so, with _Réessayer_.
import {
  budgetMonthOf,
  canRestart,
  type LocalState,
  type PlanContext,
} from "@pocket/shared";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo } from "react";
import { AccessibilityInfo, BackHandler } from "react-native";
import { deviceToday } from "@/data/today";
import { PLAN_COPY } from "../plan/copy";
import { buildPlanContext } from "../plan/plan-data";
import {
  localApi as api,
  retryOpen,
  usePocketData,
  useStoreView,
} from "../plan/pocket-store";
import { EmptyState } from "../pocket/EmptyState";
import { Button } from "../system/Button";
import { IconButton } from "../system/IconButton";
import { Screen } from "../system/Screen";
import { SETUP_COPY as C, STEP_HELP } from "./copy";
import { leaveSetup, type SetupContextValue, SetupProvider } from "./frame";
import { closeTarget, rulesForSetup, setupStateOf, stepGuard } from "./route";
import {
  nextStep,
  previousStep,
  SETUP_PHASE_STEPS,
  type SetupPhaseStep,
  skippedAnnouncement,
  skippedSteps,
} from "./steps";
import { AccountsStep } from "./steps/AccountsStep";
import { BeginStep } from "./steps/BeginStep";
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
  const steps = SETUP_PHASE_STEPS;
  const state = data ? setupStateOf(data.settings) : null;
  // The last step opened again, for a month set up before it existed. Once a
  // restart is in (this one, or another device's synced), it goes Home.
  const build = useCallback(
    (now: LocalState) => canRestart(now, today),
    [today],
  );
  const restart = useStoreView(build) === true;
  const guard = state ? stepGuard(param, state, steps, restart) : null;
  const step = guard && "show" in guard ? guard.show : null;
  const previous = step && !restart ? previousStep(step, steps) : null;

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
  const back = () => {
    if (previous) router.replace(`/setup/${previous}`);
    else if (restart && router.canGoBack()) router.back();
    else close();
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  });

  // Skipped steps are announced on the last step (setup.md § Accessibility).
  const skippedNow = step && data && !restart ? skippedSteps(step, data) : [];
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
    help: STEP_HELP[step],
    restart,
    skipped: skippedNow.map((s) => steps.indexOf(s) + 1),
  };
  return (
    <SetupProvider value={value}>
      <Screen
        onBack={previous || restart ? back : undefined}
        actions={restart ? undefined : closeButton}
      >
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
      return <BeginStep />;
  }
}
