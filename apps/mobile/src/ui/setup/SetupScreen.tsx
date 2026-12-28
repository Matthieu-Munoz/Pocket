// Premiers pas on Android (setup.md § Android layout): one step per screen,
// `/setup/[step]`, read from the local store and written by commands, offline
// too (local-first plan, Task RMP1). The bar (`StepBar`) goes to the
// previous step from step 2 and leaves setup; the system back does the same
// (step 1: leaves). A step takes the place of another in this one screen
// (`Steps`), under the bar. An unknown step goes to the resume step; a finished setup goes Home. Until the store is open the screen is blank; a store that
// couldn't open says so, with _Réessayer_.
import {
  budgetMonthOf,
  canRestart,
  type LocalState,
  type PlanContext,
} from "@pocket/shared";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { BackHandler } from "react-native";
import { deviceToday } from "@/data/today";
import { buildPlanContext } from "../plan/plan-data";
import {
  localApi as api,
  usePocketData,
  useStoreView,
} from "../plan/pocket-store";
import { Screen } from "../system/Screen";
import { StoreFailed } from "../system/StoreGate";
import { leaveSetup, type SetupContextValue, Steps } from "./frame";
import { closeTarget, rulesForSetup, setupStateOf, stepGuard } from "./route";
import { StepBar } from "./StepBar";
import {
  previousStep,
  SETUP_PHASE_STEPS,
  type SetupPhaseStep,
  STEP_HELP,
} from "./steps";
import { AccountsStep } from "./steps/AccountsStep";
import { BeginStep } from "./steps/BeginStep";
import { LinesStep } from "./steps/LinesStep";
import { StartDayStep } from "./steps/StartDayStep";

export function SetupScreen({ param }: { param: string | undefined }) {
  const today = deviceToday();
  const { data, failed } = usePocketData(today);
  const rules = useMemo(
    () => rulesForSetup(data?.rules ?? [], today),
    [data?.rules, today],
  );
  const state = data ? setupStateOf(data.settings) : null;
  // The last step opened again, for a month set up before it existed. Once a
  // restart is in (this one, or another device's synced), it goes Home.
  const build = useCallback(
    (now: LocalState) => canRestart(now, today),
    [today],
  );
  const restart = useStoreView(build) === true;
  const guard = state
    ? stepGuard(param, state, SETUP_PHASE_STEPS, restart)
    : null;
  const step = guard && "show" in guard ? guard.show : null;
  const previous = step && !restart ? previousStep(step) : null;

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
    if (previous) router.setParams({ step: previous });
    else if (restart && router.canGoBack()) router.back();
    else close();
  };

  const onBack = useRef(back);
  useEffect(() => {
    onBack.current = back;
  });
  // Only while setup is on top: a screen opened over it pops itself.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        onBack.current();
        return true;
      });
      return () => sub.remove();
    }, []),
  );

  const bar = (
    <StepBar
      step={step}
      restart={restart}
      onBack={previous || restart ? back : undefined}
      onClose={close}
    />
  );

  if (!data || !state) {
    return <Screen header={bar}>{failed ? <StoreFailed /> : null}</Screen>;
  }
  if (!step) return <Screen header={bar} />;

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
    data,
    today,
    rules,
    current: budgetMonthOf(today, rules),
    ctx,
    help: STEP_HELP[step],
    restart,
  };
  return (
    <Screen header={bar}>
      <Steps value={value}>
        <StepContent step={step} />
      </Steps>
    </Screen>
  );
}

function StepContent({ step }: { step: SetupPhaseStep }) {
  switch (step) {
    case "start-day":
      return <StartDayStep />;
    case "accounts":
      return <AccountsStep />;
    case "lines":
      return <LinesStep />;
    case "already":
      return <BeginStep />;
  }
}
