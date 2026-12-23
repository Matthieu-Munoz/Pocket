import {
  type ComptesPage,
  type ComptesPot,
  COMPTES_COPY as copy,
  potTrial,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { router, useIsFocused } from "expo-router";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useLatestState } from "../add/useLatestState";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { SETTLE_MS } from "../pocket/result-strip";
import { Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { CrossFade } from "../system/CrossFade";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { PressBase } from "../system/PressBase";
import { Reveal } from "../system/Reveal";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { DetailRow } from "./DatedRows";
import { openLineEditor, openPayWithPot } from "./routes";

type Editor = NonNullable<ComptesPot["editor"]>;
type Trial = Pick<Editor, "amount" | "lineId">;
type Step = "increase" | "decrease" | "aim";

/** Keep an amount over a refresh of its own line. Never move it to a new line. */
export function usePotTrial(page: ComptesPage | null) {
  const detail = page?.view.detail;
  const original = detail?.kind === "pot" ? detail.pot : null;
  const [draft, setDraft, latest] = useLatestState<{ trial?: Trial }>(
    () => ({}),
  );
  const snackbar = useSnackbar();
  const focused = useIsFocused();
  const valid = draft.trial?.lineId === original?.editor?.lineId;
  const pot = useMemo(() => {
    if (!page || !original || !draft.trial || !valid) return original;
    return potTrial(
      page.input,
      page.bundle.today,
      original.id,
      draft.trial.amount,
    );
  }, [page, original, draft, valid]);

  useEffect(() => {
    if (!focused || !draft.trial || !original || pot?.editor?.change) return;
    setDraft({});
    if (!valid) snackbar.show({ message: copy.goneLine });
  }, [focused, draft, original, pot, valid, setDraft, snackbar]);

  const change = pot?.editor?.change;
  const speech =
    focused && change
      ? [pot?.editor?.spoken, pot?.result?.spoken, change.spoken]
          .filter(Boolean)
          .join(". ")
      : null;
  useEffect(() => {
    if (!speech) return;
    const timer = setTimeout(
      () => AccessibilityInfo.announceForAccessibility(speech),
      SETTLE_MS,
    );
    return () => clearTimeout(timer);
  }, [speech]);

  function step(direction: Step) {
    if (!page || !original?.editor) return;
    // Two taps may arrive before React has painted the first trial.
    const pending = latest().trial;
    const current =
      pending === draft.trial
        ? pot
        : pending?.lineId === original.editor.lineId
          ? potTrial(page.input, page.bundle.today, original.id, pending.amount)
          : original;
    const next = current?.editor?.[direction];
    if (!next) return;
    setDraft(
      next.amount === original.editor.amount
        ? {}
        : { trial: { amount: next.amount, lineId: original.editor.lineId } },
    );
  }
  return {
    pot,
    step,
    cancel: () => setDraft({}),
    latest: () => latest().trial,
  };
}

type Props = {
  pot: ComptesPot;
  renderPot: (pot: ComptesPot) => ReactNode;
  onStep: (step: Step) => void;
  /** _Chaque mois_ pressed: its exact amount, on the keypad. */
  onType: () => void;
  onKeep: () => void;
  onCancel: () => void;
  busy: boolean;
  /** Its `FormError`, always mounted. */
  error: ReactNode;
};

/** Between two steps while − or + is held: a rate of input, not a movement. */
export const HOLD_REPEAT_MS = 150;

/** One step at each beat while the finger stays down, until the limit. */
function useHeldSteps(
  step: () => void,
  can: boolean,
  onHold: (holding: boolean) => void,
) {
  const beat = useRef<ReturnType<typeof setInterval> | null>(null);
  const latest = useRef(step);
  latest.current = step;
  const stop = useCallback(() => {
    if (!beat.current) return;
    clearInterval(beat.current);
    beat.current = null;
    onHold(false);
  }, [onHold]);
  useEffect(() => {
    if (!can) stop();
  }, [can, stop]);
  useEffect(() => stop, [stop]);
  return {
    stop,
    start: () => {
      stop();
      onHold(true);
      const next = () => {
        haptic("segmentTick");
        latest.current();
      };
      next();
      beat.current = setInterval(next, HOLD_REPEAT_MS);
    },
  };
}

/**
 * What a `CrossFade` takes for its value: a held step keeps the one before, so
 * its words change at once. A fade restarted at each beat can't be read.
 */
function useFadeValue<T>(value: T, holding: boolean): T {
  const [shown, setShown] = useState({ value, fade: value });
  if (shown.value === value) return shown.fade;
  const fade =
    holding && shown.fade !== undefined && value !== undefined
      ? shown.fade
      : value;
  setShown({ value, fade });
  return fade;
}

function StepButton({
  editor,
  direction,
  busy,
  onStep,
  onHold,
}: Pick<Props, "busy" | "onStep"> & {
  onHold: (holding: boolean) => void;
  direction: "increase" | "decrease";
  editor: Editor;
}) {
  const { pocket, colors } = useTheme();
  const step = editor[direction];
  const can = !busy && !!step;
  const held = useHeldSteps(() => onStep(direction), can, onHold);
  return (
    // A press down has no "up" of its own to stop on (`PressBase`).
    <View onTouchEnd={held.stop} onTouchCancel={held.stop}>
      <PressBase
        // The neutral key base, as web, the lock and Plan's stepper (FC-09).
        variant="key"
        radius={corner.medium}
        minTarget={size.touchTarget}
        objectStyle={[styles.step, { backgroundColor: pocket.object }]}
        stateLayer={pocket.ink}
        accessibilityLabel={step?.spoken ?? copy[direction]}
        disabled={!can}
        onPress={() => onStep(direction)}
        onLongPress={held.start}
        testID={`pot-${direction}`}
      >
        <Icon
          name={direction === "increase" ? "add" : "remove"}
          color={step ? pocket.ink : colors.onSurfaceVariant}
        />
      </PressBase>
    </View>
  );
}

export function PotEditor({
  pot,
  renderPot,
  onStep,
  onType,
  onKeep,
  onCancel,
  busy,
  error,
}: Props) {
  const { pocket } = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const stacked = stacksAt(fontScale);
  const narrow = width < 350;
  const { editor, result, pay, create } = pot;
  const change = editor?.change;
  const [holding, setHolding] = useState(false);
  const amountFade = useFadeValue(editor?.amount, holding);
  const resultFade = useFadeValue(result?.text, holding);
  const effectFade = useFadeValue(change?.effect, holding);
  const fact = [textStyle("bodyMedium"), { color: pocket.pencil }];
  const number = amountTextStyle("display", "real");
  const monthly = amountTextStyle("title", "planned");
  const total = amountTextStyle("body", "real", true);
  return (
    <>
      <Arrive index={0}>
        <View
          style={[
            styles.hero,
            !stacked && styles.heroRow,
            { gap: narrow ? 14 : 18 },
          ]}
          accessible
          accessibilityLabel={[pot.spoken, pot.owedSpoken, pot.billSpoken]
            .filter(Boolean)
            .join(". ")}
        >
          <View
            style={{ width: narrow ? 118 : 150, height: size.potPage }}
            importantForAccessibility="no-hide-descendants"
          >
            {renderPot(pot)}
          </View>
          <View style={styles.summary}>
            <CrossFade value={pot.balance}>
              <Text
                style={[number, { color: pocket.ink }]}
                adjustsFontSizeToFit
                numberOfLines={1}
              >
                {widenSeparators(pot.balance, number)}
              </Text>
            </CrossFade>
            <RowMotion scope={pot.id}>
              {(["goal", "owed", "bill"] as const).map((key) => {
                const said = pot[key];
                return said ? (
                  <CrossFade key={key} value={said} quiet>
                    <Text style={fact}>{widenSeparators(said, fact)}</Text>
                  </CrossFade>
                ) : null;
              })}
            </RowMotion>
          </View>
        </View>
      </Arrive>
      <Arrive index={1}>
        <RowMotion scope={pot.id}>
          {editor ? (
            <View key="editor" style={styles.row}>
              <Text style={[textStyle("bodyLarge"), { color: pocket.ink }]}>
                {editor.label}
              </Text>
              <View style={styles.controls}>
                <StepButton
                  editor={editor}
                  direction="decrease"
                  busy={busy}
                  onStep={onStep}
                  onHold={setHolding}
                />
                {/* A press of − or + is the person's, though nothing is saved. */}
                <RingPressable
                  ring={{ radius: corner.small }}
                  accessibilityRole="button"
                  accessibilityLabel={editor.spoken}
                  disabled={busy}
                  onPress={onType}
                  style={styles.monthly}
                >
                  <CrossFade
                    value={amountFade ?? editor.amount}
                    own={change ? true : undefined}
                    align="center"
                  >
                    <Text
                      style={[monthly, styles.center, { color: pocket.pencil }]}
                      adjustsFontSizeToFit
                      numberOfLines={1}
                    >
                      {widenSeparators(editor.amountText, monthly)}
                    </Text>
                  </CrossFade>
                </RingPressable>
                <StepButton
                  editor={editor}
                  direction="increase"
                  busy={busy}
                  onStep={onStep}
                  onHold={setHolding}
                />
              </View>
            </View>
          ) : null}
          {create ? (
            <Button
              key="create"
              variant="text"
              flush="start"
              label={create.label}
              onPress={() =>
                router.push({
                  pathname: "/plan/line/[id]",
                  params: { id: "new", kind: create.kind, pot: create.potId },
                })
              }
            />
          ) : null}
          {pot.lines.map((line) => (
            <DetailRow
              key={line.lineId}
              label={line.name}
              amount={line.amount}
              planned
              spoken={line.spoken}
              onPress={() => openLineEditor(line.lineId)}
            />
          ))}
          {result || editor?.aim ? (
            <View key="result" style={styles.row}>
              {result ? (
                <CrossFade value={resultFade ?? result.text} quiet>
                  <Text
                    style={[textStyle("bodyLarge"), { color: pocket.pencil }]}
                    accessibilityLabel={result.spoken}
                  >
                    {result.amount ? (
                      <Text style={[total, { color: pocket.ink }]}>
                        {widenSeparators(result.amount, total)}
                      </Text>
                    ) : null}
                    {result.amount
                      ? result.suffix
                      : widenSeparators(result.text, fact)}
                  </Text>
                </CrossFade>
              ) : null}
              {editor?.aim ? (
                <Button
                  label={editor.aim.label}
                  accessibilityLabel={editor.aim.spoken}
                  variant="text"
                  flush="end"
                  style={styles.aim}
                  onPress={() => onStep("aim")}
                  disabled={busy}
                />
              ) : null}
            </View>
          ) : null}
        </RowMotion>
        <Reveal open={Boolean(change)}>
          {change ? (
            <CrossFade value={effectFade ?? change.effect} quiet>
              <Text style={fact} accessibilityLabel={change.spoken}>
                {widenSeparators(change.effect, fact)}
              </Text>
            </CrossFade>
          ) : null}
        </Reveal>
        {error}
        <Reveal open={Boolean(change)}>
          {change ? (
            <View style={styles.actions}>
              <Button
                label={change.keep}
                accessibilityLabel={change.keepSpoken}
                variant="tonal"
                loading={busy}
                onPress={onKeep}
              />
              <Button
                label={change.cancel}
                variant="text"
                disabled={busy}
                onPress={onCancel}
              />
            </View>
          ) : null}
        </Reveal>
        {pay ? (
          <View style={styles.actions}>
            <Button
              variant="tonal"
              label={pay.label}
              disabled={pay.disabled || busy}
              onPress={() => openPayWithPot(pay.potId)}
            />
            {pay.hint ? <Text style={fact}>{pay.hint}</Text> : null}
          </View>
        ) : null}
      </Arrive>
    </>
  );
}

const styles = StyleSheet.create({
  hero: { paddingTop: space[2] + space.half },
  heroRow: { flexDirection: "row", alignItems: "center" },
  summary: { flexShrink: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    justifyContent: "space-between",
    minHeight: size.touchTarget,
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    maxWidth: "100%",
  },
  // At the row's end, on a line of its own too.
  aim: { marginStart: "auto" },
  step: { height: size.button, alignItems: "center", justifyContent: "center" },
  monthly: {
    flexShrink: 1,
    minHeight: size.touchTarget,
    justifyContent: "center",
  },
  center: { textAlign: "center" },
  actions: {
    marginTop: space[2],
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space[2],
  },
});
