// Setup's shared frame on Android (setup.md § Android layout): what every
// step reads (`useSetup`), how a step moves on (`useSetupNav`: _Continuer_
// saves the step then stores the next one; the last step's _Commencer_ is
// its own command, which finishes setup, then opens Home), and the layout: the progress, the title
// (the heading, carrying the progress in its label), one sentence of help,
// the message of a failed save at the top with _Réessayer_, the step's
// content, and the buttons at the bottom in thumb reach. The steps change in
// one screen (`Steps`), each beside the other.
import type {
  IsoDate,
  MonthKey,
  MonthStartRule,
  PlanContext,
} from "@pocket/shared";
import { motion, space } from "@pocket/tokens";
import { router } from "expo-router";
import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { LocalData } from "@/data/view";
import { textStyle } from "../fonts";
import { focusOn } from "../objects/focus";
import { localApi as api } from "../plan/pocket-store";
import { writeErrorMessage } from "../plan/useOnline";
import { Arrival, Arrive } from "../system/Arrive";
import { BottomBar } from "../system/BottomBar";
import { Button } from "../system/Button";
import { FormError } from "../system/FormError";
import { haptic } from "../system/haptics";
import { Reveal } from "../system/Reveal";
import { ScreenScrollView } from "../system/Screen";
import { SharedAxis } from "../system/SharedAxis";
import { useTheme } from "../theme";
import { SETUP_COPY as C, titleLabel } from "./copy";
import { SETUP_DONE_TARGET } from "./route";
import { type ProgressMark, SetupProgress } from "./SetupProgress";
import {
  nextStep,
  type SetupPhaseStep,
  STEP_TITLES,
  skippedAnnouncement,
  stepLabel,
} from "./steps";

export type SetupContextValue = {
  step: SetupPhaseStep;
  steps: readonly SetupPhaseStep[];
  data: LocalData;
  today: IsoDate;
  /** The stored rules, or the 5th step 1 offers before it is saved. */
  rules: MonthStartRule[];
  /** The budget month setup happens in. */
  current: MonthKey;
  ctx: PlanContext;
  help: string;
  /** The last step opened to start the month again: no progress, its own button. */
  restart: boolean;
  /** 1-based steps passed with _Passer_. */
  skipped: number[];
};

const SetupContext = createContext<SetupContextValue | null>(null);
export const SetupProvider = SetupContext.Provider;

export function useSetup(): SetupContextValue {
  const value = use(SetupContext);
  if (!value) throw new Error("useSetup outside a setup step");
  return value;
}

/** Where the step before this one stood; null on the first one shown. */
const CameFrom = createContext<ProgressMark | null>(null);

/**
 * The steps, one at a time (06-motion § Transitions, shared axis X): the next
 * one comes from the right, the previous one from the left, its progress
 * going on from where the last step left it. Only the first one shown
 * arrives. `value` goes in with the step, so the one that leaves keeps its
 * own title.
 */
export function Steps({
  value,
  children,
}: {
  value: SetupContextValue;
  children: ReactNode;
}) {
  const { step, steps, skipped } = value;
  const current = steps.indexOf(step) + 1;
  const last = useRef<ProgressMark | null>(null);
  const from = last.current?.current === current ? null : last.current;
  useEffect(() => {
    last.current = { current, skipped };
  });
  return (
    <Arrival>
      <SharedAxis
        at={current}
        direction={(a, b) => (b > a ? 1 : -1)}
        style={styles.steps}
      >
        <CameFrom value={from}>
          <SetupProvider value={value}>{children}</SetupProvider>
        </CameFrom>
      </SharedAxis>
    </Arrival>
  );
}

/**
 * TalkBack goes to the new step's title: what it was on left with the step
 * before. Once it has faded in, as Android gives no focus to what is still
 * transparent. The last step says the skipped ones (setup.md § Accessibility)
 * in that title, `passed`: an announcement of its own would be cut off by the
 * focus. On the first step shown no focus moves, so there it is announced.
 */
function useStepFocus(changed: boolean, passed: string | null) {
  const title = useRef<HostInstance | null>(null);
  const [came] = useState(changed);
  useEffect(() => {
    if (!came && passed) AccessibilityInfo.announceForAccessibility(passed);
  }, [came, passed]);
  useEffect(() => {
    if (!came) return;
    const timer = setTimeout(
      () => focusOn(() => title.current),
      motion.web.effectsDefault.duration,
    );
    return () => clearTimeout(timer);
  }, [came]);
  return title;
}

/** Leaves setup for `to` (the tabs under it stay, on `to`). */
let leftAt = 0;
export function leaveSetup(to: string) {
  // Once: _Commencer_ leaves, and the finished setup's own guard would too.
  const now = Date.now();
  if (now - leftAt < 1000) return;
  leftAt = now;
  const href = to as Parameters<typeof router.replace>[0];
  if (router.canDismiss()) {
    router.dismissAll();
    router.navigate(href);
  } else router.replace(href);
}

export type Busy = "continue" | "skip" | null;

/**
 * _Continuer_ / _Passer_ / _Commencer_: commands on the local store, offline
 * too (local-first plan, Task RMP1). A failed save keeps the step and
 * its values, its message at the top with _Réessayer_ (R13). `save` may
 * return false to stay (a field to fix). `done` runs once the next step is
 * stored too, before it opens: what a retry of `save` needs is let go there,
 * not in `save`.
 */
export function useSetupNav() {
  const { step, steps } = useSetup();
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const last = useRef<() => void>(() => {});
  // Retry holds an earlier render’s callback. Guard the write synchronously.
  const advancing = useRef(false);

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
        const next = nextStep(step, steps);
        if (next) {
          await api.setupPatch({ body: { step: next } });
          done?.();
          // The same screen on its next step, which slides in.
          router.setParams({ step: next });
        } else {
          // The last step's own command finished setup (`month.begin`).
          haptic("confirm");
          leaveSetup(SETUP_DONE_TARGET);
        }
      } catch (failure) {
        haptic("reject");
        setError(writeErrorMessage(failure));
      } finally {
        advancing.current = false;
        setBusy(null);
      }
    },
    [step, steps],
  );

  const errorBox = (
    <FormError
      gap={styles.content.gap}
      message={error}
      icon="error"
      onRetry={() => last.current()}
    />
  );
  return { busy, advance, errorBox };
}

/** The step's scrolling body and its fixed bottom (buttons, step 5's margin). */
export function StepLayout({
  help: ownHelp,
  errorBox,
  bottom,
  children,
}: {
  /** In place of the step's help (step 6 with nothing to come); null: none. */
  help?: string | null;
  errorBox: ReactNode;
  bottom: ReactNode;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const { step, steps, help, skipped, restart } = useSetup();
  const index = steps.indexOf(step) + 1;
  const progress = stepLabel(step, steps);
  const sentence = ownHelp === undefined ? help : ownHelp;
  const from = use(CameFrom);
  const passed =
    nextStep(step, steps) === null && skipped.length > 0
      ? skippedAnnouncement(skipped.flatMap((n) => steps[n - 1] ?? []))
      : null;
  const title = useStepFocus(from !== null, passed);
  const spoken = titleLabel(progress, STEP_TITLES[step]);
  return (
    <>
      <ScreenScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <Arrive index={0} style={styles.head}>
          {restart ? null : (
            <SetupProgress
              label={progress}
              current={index}
              total={steps.length}
              skipped={skipped}
              from={from}
            />
          )}
          <Text
            ref={title}
            accessibilityRole="header"
            accessibilityLabel={
              restart
                ? STEP_TITLES[step]
                : [spoken, passed].filter(Boolean).join(" ")
            }
            style={[
              textStyle("headlineMedium"),
              restart ? null : styles.title,
              { color: colors.onSurface },
            ]}
          >
            {STEP_TITLES[step]}
          </Text>
          <Reveal open={sentence !== null} gap={styles.head.gap}>
            <Text
              style={[
                textStyle("bodyMedium"),
                { color: colors.onSurfaceVariant },
              ]}
            >
              {sentence}
            </Text>
          </Reveal>
        </Arrive>
        {errorBox}
        <Arrive index={1} style={styles.body}>
          {children}
        </Arrive>
      </ScreenScrollView>
      <BottomBar divider gap={BAR_GAP}>
        {bottom}
      </BottomBar>
    </>
  );
}

/**
 * _Passer_ (where the step may be empty) beside _Continuer_ / _Commencer_.
 * With something `missing`, _Continuer_ stays enabled and a press says what,
 * above the buttons (patterns § The save button).
 */
export function StepButtons({
  busy,
  onContinue,
  onSkip,
  missing = null,
  label,
}: {
  busy: Busy;
  onContinue: () => void;
  onSkip?: () => void;
  /** What the step still needs. */
  missing?: string | null;
  /** In place of _Continuer_ / _Commencer_ (the restart). */
  label?: string;
}) {
  const { step, steps } = useSetup();
  const last = nextStep(step, steps) === null;
  const [told, setTold] = useState(false);
  const go = () => {
    if (missing === null) return onContinue();
    haptic("reject");
    setTold(true);
  };
  return (
    <>
      <FormError gap={BAR_GAP} message={told ? missing : null} icon="error" />
      <View style={styles.buttons}>
        {onSkip ? (
          <Button
            variant="text"
            flush="start"
            label={C.skip}
            loading={busy === "skip"}
            disabled={busy === "continue"}
            onPress={onSkip}
          />
        ) : null}
        <View style={styles.spacer} />
        <Button
          variant="primary"
          label={label ?? (last ? C.start : C.continue)}
          loading={busy === "continue"}
          disabled={busy === "skip"}
          onPress={go}
        />
      </View>
    </>
  );
}

/** Between the bottom bar's rows. */
const BAR_GAP = space[3];

const styles = StyleSheet.create({
  steps: { flex: 1 },
  head: { gap: space[2] },
  content: {
    paddingHorizontal: space[4],
    paddingTop: space[2],
    paddingBottom: space[8],
    gap: space[2],
  },
  title: { marginTop: space[6] },
  body: { marginTop: space[4], gap: space[4] },
  buttons: { flexDirection: "row", alignItems: "center" },
  spacer: { flex: 1 },
});
