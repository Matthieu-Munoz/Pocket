// Setup's shared frame on Android (setup.md § Android layout): what every
// step reads (`useSetup`), how a step moves on (`useSetupNav`: _Continuer_
// saves the step then stores the next one; the last step's _Commencer_ is
// its own command, which finishes setup, then opens Home), and the layout:
// the title (the heading, carrying the progress in its label), one sentence
// of help, the message of a failed save at the top with _Réessayer_, the
// step's content, and the button at the bottom in thumb reach. The steps
// change in one screen (`Steps`), each beside the other, under the bar that
// stays (`StepBar`).
import {
  flowStepLabel,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  type PlanContext,
} from "@pocket/shared";
import { lock, motion, size, space } from "@pocket/tokens";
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
  type HostInstance,
  StyleSheet,
  Text,
  type TextStyle,
  useWindowDimensions,
  View,
} from "react-native";
import type { LocalData } from "@/data/view";
import { objectTextStyle, textStyle } from "../fonts";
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
import {
  nextStep,
  SETUP_PHASE_STEPS,
  type SetupPhaseStep,
  STEP_TITLES,
} from "./steps";

export type SetupContextValue = {
  step: SetupPhaseStep;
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
};

const SetupContext = createContext<SetupContextValue | null>(null);
export const SetupProvider = SetupContext.Provider;

export function useSetup(): SetupContextValue {
  const value = use(SetupContext);
  if (!value) throw new Error("useSetup outside a setup step");
  return value;
}

/** Whether this step took the place of another. */
const Changed = createContext(false);

/**
 * The steps, one at a time (06-motion § Transitions, shared axis X): the next
 * one comes from the right, the previous one from the left. Only the first
 * one shown arrives. `value` goes in with the step, so the one that leaves
 * keeps its own title.
 */
export function Steps({
  value,
  children,
}: {
  value: SetupContextValue;
  children: ReactNode;
}) {
  const at = SETUP_PHASE_STEPS.indexOf(value.step);
  const [first] = useState(at);
  const [moved, setMoved] = useState(false);
  if (at !== first && !moved) setMoved(true);
  return (
    <Arrival>
      <SharedAxis
        at={at}
        direction={(a, b) => (b > a ? 1 : -1)}
        style={styles.steps}
      >
        <Changed value={moved}>
          <SetupProvider value={value}>{children}</SetupProvider>
        </Changed>
      </SharedAxis>
    </Arrival>
  );
}

/**
 * TalkBack goes to the new step's title: what it was on left with the step
 * before. Once it has faded in, as Android gives no focus to what is still
 * transparent. On the first step shown no focus moves.
 */
function useStepFocus() {
  const title = useRef<HostInstance | null>(null);
  const changed = use(Changed);
  const [came] = useState(changed);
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

/**
 * _Continuer_ / _Commencer_: commands on the local store, offline
 * too (local-first plan, Task RMP1). A failed save keeps the step and
 * its values, its message at the top with _Réessayer_ (R13). `save` may
 * return false to stay (a field to fix). `done` runs once the next step is
 * stored too, before it opens: what a retry of `save` needs is let go there,
 * not in `save`. `attempt`: a press's writes that stay on the step.
 */
export function useSetupNav() {
  const { step } = useSetup();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const last = useRef<() => void>(() => {});
  // Retry holds an earlier render’s callback. Guard the write synchronously.
  const advancing = useRef(false);

  const attempt = useCallback(async (work: () => Promise<unknown>) => {
    if (advancing.current) return;
    advancing.current = true;
    last.current = () => void attempt(work);
    setError(null);
    try {
      await work();
    } catch (failure) {
      haptic("reject");
      setError(writeErrorMessage(failure));
    } finally {
      advancing.current = false;
    }
  }, []);

  const advance = useCallback(
    (save?: () => Promise<unknown>, done?: () => void) =>
      attempt(async () => {
        setBusy(true);
        try {
          if (save && (await save()) === false) return;
          const next = nextStep(step);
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
        } finally {
          setBusy(false);
        }
      }),
    [step, attempt],
  );

  const errorBox = (
    <FormError
      gap={styles.content.gap}
      message={error}
      icon="error"
      onRetry={() => last.current()}
    />
  );
  return { busy, advance, attempt, errorBox };
}

/** A step's title on a phone this narrow is smaller. */
const NARROW = 360;

/** The locked title, 25/31 (22/27 on a narrow phone), in `headlineSmall`'s cut. */
export function stepTitleStyle(width: number): TextStyle {
  const role = textStyle("headlineSmall");
  const [font, line] = width <= NARROW ? [-2, -5] : [1, -1];
  return {
    ...role,
    fontSize: role.fontSize + font,
    lineHeight: role.lineHeight + line,
  };
}

/** The step's scrolling body and its fixed bottom. */
export function StepLayout({
  help: ownHelp,
  errorBox,
  before,
  bottom,
  children,
}: {
  /** In place of the step's help (the last step with nothing to come); null: none. */
  help?: string | null;
  errorBox: ReactNode;
  /** The figure pinned over the button, under a rule. */
  before?: ReactNode;
  bottom: ReactNode;
  children: ReactNode;
}) {
  const { colors, pocket } = useTheme();
  const { width } = useWindowDimensions();
  const { step, help, restart } = useSetup();
  const sentence = ownHelp === undefined ? help : ownHelp;
  const title = useStepFocus();
  return (
    <>
      <ScreenScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <Arrive index={0} style={styles.head}>
          <Text
            ref={title}
            accessibilityRole="header"
            accessibilityLabel={
              restart
                ? STEP_TITLES[step]
                : titleLabel(flowStepLabel(step), STEP_TITLES[step])
            }
            style={[
              stepTitleStyle(width),
              styles.title,
              { color: colors.onSurface },
            ]}
          >
            {STEP_TITLES[step]}
          </Text>
          <Reveal open={sentence !== null} gap={styles.head.gap}>
            <Text style={[styles.help, { color: pocket.pencil }]}>
              {sentence}
            </Text>
          </Reveal>
        </Arrive>
        {errorBox}
        <Arrive index={1} style={styles.body}>
          {children}
        </Arrive>
      </ScreenScrollView>
      <BottomBar divider={before !== undefined} gap={BAR_GAP}>
        {before}
        {bottom}
      </BottomBar>
    </>
  );
}

/**
 * _Continuer_ / _Commencer_: going back and leaving are in the bar. With
 * something `missing` it stays enabled and a press says what, above it
 * (patterns § The save button).
 */
export function StepButtons({
  busy,
  onContinue,
  missing = null,
  label,
}: {
  busy: boolean;
  onContinue: () => void;
  /** What the step still needs. */
  missing?: string | null;
  /** In place of _Continuer_ / _Commencer_ (the restart). */
  label?: string;
}) {
  const { step } = useSetup();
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
        <Button
          variant="primary"
          foot
          label={label ?? (nextStep(step) === null ? C.start : C.continue)}
          loading={busy}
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
  // The title and its help sit 4 inside the rows, the help 14 over them.
  head: {
    gap: space[1],
    marginTop: space["1half"],
    marginHorizontal: space[1],
  },
  // Large text outgrows its line: room for a _j_, without moving the help.
  title: { paddingBottom: space[2], marginBottom: -space[2] },
  help: {
    ...objectTextStyle("labelLoose"),
    lineHeight: lock.lineHeight.figureUnder,
  },
  content: {
    paddingHorizontal: space[4],
    paddingBottom: space[5],
    gap: space[2],
  },
  body: { marginTop: space["1half"], gap: space[4] },
  // The locked foot is 84 high, its button in the middle of what its
  // padding (10 and 18) leaves: 14 over it, 22 under with its base.
  buttons: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingTop: space.half,
    paddingBottom: size.pressDepth,
  },
});
