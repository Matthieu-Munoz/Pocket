// Premiers pas on Android (setup.md § Android layout): one step per screen,
// `/setup/[step]`, read from the phone's cache and written online. The top
// app bar has `arrow_back` to the previous step from step 2 and `close` to
// leave setup; the system back does the same (step 1: leaves). A step setup
// doesn't run today, or an unknown one, goes to the resume step; a finished
// setup goes Home. Before the first bootstrap (or without one, offline) the
// screen says setup needs the server.
import {
  budgetMonthOf,
  ERROR_MESSAGES,
  type PlanContext,
} from "@pocket/shared";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, BackHandler } from "react-native";
import { api } from "@/data/api";
import { useLocalData } from "@/data/local";
import { refresh } from "@/data/sync";
import { deviceToday } from "@/data/today";
import { PLAN_COPY } from "../plan/copy";
import { buildPlanContext } from "../plan/plan-data";
import { useOnline } from "../plan/useOnline";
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
  const { data, error } = useLocalData();
  const online = useOnline();
  const [retrying, setRetrying] = useState(false);
  const today = deviceToday();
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
    if (target?.patch && online) {
      // Left before step 1 is saved: launch stops opening setup.
      api
        .setupPatch({ body: target.patch })
        .then(() => refresh())
        .catch(() => {});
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
        {error ? (
          <EmptyState
            icon="cloud_off"
            title={
              online ? (error.message ?? ERROR_MESSAGES.network) : C.offline
            }
            action={
              <Button
                variant="text"
                label={PLAN_COPY.retry}
                loading={retrying}
                onPress={() => {
                  setRetrying(true);
                  refresh()
                    .catch(() => {})
                    .finally(() => setRetrying(false));
                }}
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
  };
  const value: SetupContextValue = {
    step,
    steps,
    data,
    today,
    rules,
    current: budgetMonthOf(today, rules),
    ctx,
    online,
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
