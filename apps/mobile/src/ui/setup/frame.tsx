// Setup's shared frame on Android (setup.md § Android layout): what every
// step reads (`useSetup`), how a step moves on (`useSetupNav`: _Continuer_
// saves the step then stores the next one; the last step's _Commencer_
// finishes setup and opens Home), and the layout: the progress, the title
// (the heading, carrying the progress in its label), one sentence of help,
// the message of a failed save at the top with _Réessayer_, the step's
// content, and the buttons at the bottom in thumb reach.
import type {
  IsoDate,
  MonthKey,
  MonthStartRule,
  PlanContext,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router } from "expo-router";
import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useRef,
  useState,
} from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@/data/api";
import type { LocalData } from "@/data/local";
import { refresh } from "@/data/sync";
import { textStyle } from "../fonts";
import { FormError } from "../plan/FormError";
import { writeErrorMessage } from "../plan/useOnline";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { ScreenScrollView } from "../system/Screen";
import { useTheme } from "../theme";
import { SETUP_COPY as C, titleLabel } from "./copy";
import { SETUP_DONE_TARGET } from "./route";
import { SetupProgress } from "./SetupProgress";
import { nextStep, type SetupPhaseStep, STEP_TITLES, stepLabel } from "./steps";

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
  online: boolean;
  help: string;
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
 * _Continuer_ / _Passer_ / _Commencer_. Offline nothing is tried: the
 * offline message shows with _Réessayer_. A failed save keeps the step and
 * its values, its message at the top with _Réessayer_ (R13). `save` may
 * return false to stay (a field to fix).
 */
export function useSetupNav() {
  const { step, steps, online } = useSetup();
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const last = useRef<() => void>(() => {});

  const advance = useCallback(
    async (kind: "continue" | "skip", save?: () => Promise<unknown>) => {
      if (busy) return;
      last.current = () => void advance(kind, save);
      if (!online) {
        setError(C.offline);
        return;
      }
      setBusy(kind);
      setError(null);
      try {
        if (save && (await save()) === false) return;
        const next = nextStep(step, steps);
        if (next) {
          await api.setupPatch({ body: { step: next } });
          await refresh().catch(() => {});
          router.replace(`/setup/${next}`);
        } else {
          await api.setupPatch({ body: { done: true } });
          await refresh().catch(() => {});
          haptic("confirm");
          leaveSetup(SETUP_DONE_TARGET);
        }
      } catch (failure) {
        setError(online ? writeErrorMessage(failure) : C.offline);
      } finally {
        setBusy(null);
      }
    },
    [busy, step, steps, online],
  );

  const errorBox = (
    <FormError
      message={error}
      icon={error === C.offline ? "cloud_off" : "error"}
      onRetry={() => last.current()}
    />
  );
  return { busy, advance, errorBox };
}

/** The step's scrolling body and its fixed bottom (buttons, step 5's margin). */
export function StepLayout({
  errorBox,
  bottom,
  children,
}: {
  errorBox: ReactNode;
  bottom: ReactNode;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { step, steps, help, skipped, online } = useSetup();
  const index = steps.indexOf(step) + 1;
  const progress = stepLabel(step, steps);
  return (
    <>
      <ScreenScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <SetupProgress
          label={progress}
          current={index}
          total={steps.length}
          skipped={skipped}
        />
        <Text
          accessibilityRole="header"
          accessibilityLabel={titleLabel(progress, STEP_TITLES[step])}
          style={[
            textStyle("headlineMedium"),
            styles.title,
            { color: colors.onSurface },
          ]}
        >
          {STEP_TITLES[step]}
        </Text>
        <Text
          style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
        >
          {help}
        </Text>
        {online ? null : <FormError message={C.offline} icon="cloud_off" />}
        {errorBox}
        <View style={styles.body}>{children}</View>
      </ScreenScrollView>
      <View
        style={[
          styles.bottom,
          {
            paddingBottom: space[4] + insets.bottom,
            backgroundColor: colors.surface,
            borderTopColor: colors.outlineVariant,
          },
        ]}
      >
        {bottom}
      </View>
    </>
  );
}

/** _Passer_ (where the step may be empty) beside _Continuer_ / _Commencer_. */
export function StepButtons({
  busy,
  onContinue,
  onSkip,
  continueDisabled = false,
}: {
  busy: Busy;
  onContinue: () => void;
  onSkip?: () => void;
  continueDisabled?: boolean;
}) {
  const { step, steps } = useSetup();
  const last = nextStep(step, steps) === null;
  return (
    <View style={styles.buttons}>
      {onSkip ? (
        <Button
          variant="text"
          label={C.skip}
          loading={busy === "skip"}
          disabled={busy === "continue"}
          onPress={onSkip}
        />
      ) : null}
      <View style={styles.spacer} />
      <Button
        variant="primary"
        label={last ? C.start : C.continue}
        loading={busy === "continue"}
        disabled={continueDisabled || busy === "skip"}
        onPress={onContinue}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: space[4],
    paddingTop: space[2],
    paddingBottom: space[8],
    gap: space[2],
  },
  title: { marginTop: space[6] },
  body: { marginTop: space[4], gap: space[4] },
  bottom: {
    paddingHorizontal: space[4],
    paddingTop: space[3],
    gap: space[3],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  buttons: { flexDirection: "row", alignItems: "center" },
  spacer: { flex: 1 },
});
