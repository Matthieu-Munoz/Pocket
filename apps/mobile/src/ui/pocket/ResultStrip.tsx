// What a form will create, pinned above its primary button (pocket-components
// § Result strip; patterns § Computed results). Réglages' start-day sentence
// was the model. Three shapes:
// - a label at the start and its figure at the end, pencil `amount.title` for
//   a plan figure, ink for a real one (the figure goes under the label when
//   the two don't fit on one line; from 130 % font it always does, at the
//   start, and a suffix wraps under its figure rather than run past the
//   screen's edge);
// - `size="display"`: setup step 6's large strip, the label above its figure
//   in `amount.display`;
// - a sentence, `bodyMedium`, in pencil (upright) for a planned result with
//   its amounts in the slanted pencil figures, in ink for a real one; with a
//   label, the label above it (setup step 5's margin below zero, said in
//   words: _Marge prévue en décembre_ over _311 € de plus que les revenus
//   prévus_, never a minus).
// A figure can take a suffix after it, in the sentence's upright words
// (_29,17 € par mois_), spoken before _prévu(s)_.
// With no figure yet, the label alone; with no label either (the
// instalment's schedule, a sentence with no label), no strip. The figure
// cross-fades to a new value (`spring.effects.default`), never rolls. TalkBack hears one polite live
// region laid over the strip, which speaks the result once typing pauses
// (600 ms); the drawn strip is its sibling, hidden from TalkBack, so its
// redraw on each keystroke isn't announced. FormSheet's `action` and
// StepLayout's `bottom` place it, above their button.
import type { Cents } from "@pocket/shared";
import { motion, space } from "@pocket/tokens";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
} from "react-native-reanimated";
import { stacksAt } from "../font-scale";
import { type AmountKind, amountTextStyle, textStyle } from "../fonts";
import { springFor } from "../motion";
import { useTheme } from "../theme";
import { MoneyText, widenSeparators } from "./MoneyText";
import {
  createSettler,
  SETTLE_MS,
  type Settler,
  sentenceRuns,
  spokenResult,
} from "./result-strip";

/** A cross-fade is opacity only: it plays under reduced motion too. */
const FADE = {
  ...springFor(motion.expressive.effectsFast),
  reduceMotion: ReduceMotion.Never,
};
function useResultFade(value: string | number | undefined) {
  const opacity = useSharedValue(1);
  const previous = useRef(value);
  useLayoutEffect(() => {
    if (previous.current === value) return;
    previous.current = value;
    // Replace the animation from its current opacity. Only committed text
    // remains in the tree, including while editing a sentence.
    opacity.value =
      value === undefined
        ? 1
        : withSequence(withSpring(0.75, FADE), withSpring(1, FADE));
  }, [opacity, value]);
  return useAnimatedStyle(() => ({ opacity: opacity.value }));
}

export type ResultStripProps = {
  /** What the figure is: _À mettre de côté_, _Marge prévue en décembre_. */
  label?: string;
  /** The figure; left out while it can't be computed (the label shows alone). */
  amount?: Cents;
  /** Words after the figure, part of it: _par mois_ (_29,17 € par mois_). */
  suffix?: string;
  /**
   * A result that is a schedule or a comparison, in place of the figure; under
   * the label when there is one (a figure said in words).
   */
  sentence?: string;
  /** A plan figure is pencil, a real one ink. */
  kind: AmountKind;
  /** `display`: setup step 6's strip, the size of the hero it previews. */
  size?: "title" | "display";
};

export function ResultStrip({
  label,
  amount,
  suffix,
  sentence,
  kind,
  size = "title",
}: ResultStripProps) {
  const { colors, pocket } = useTheme();
  const { fontScale } = useWindowDimensions();
  // Large text: the figure under the label, at the start (10-accessibility).
  const stacked = stacksAt(fontScale) && size === "title";
  const spoken = useSettled(
    spokenResult({ label, amount, suffix, sentence, kind }),
  );
  const fade = useResultFade(sentence ?? amount);
  const words = kind === "planned" ? pocket.pencil : pocket.ink;
  const labelText = label ? (
    <Text
      style={[
        textStyle("bodyMedium"),
        { color: colors.onSurfaceVariant },
        size === "title" && styles.rowLabel,
      ]}
    >
      {label}
    </Text>
  ) : null;
  const figure =
    amount === undefined ? null : (
      <Animated.View
        style={[
          fade,
          size === "title" && !stacked && styles.rowFigure,
          suffix ? styles.withSuffix : null,
          suffix && stacked ? styles.suffixWraps : null,
        ]}
      >
        <MoneyText cents={amount} kind={kind} amountStyle={size} />
        {suffix ? (
          <Text style={[textStyle("bodyMedium"), { color: words }]}>
            {suffix}
          </Text>
        ) : null}
      </Animated.View>
    );
  // No result and no label to show alone: no strip, no empty live region.
  if (!label && amount === undefined && sentence === undefined) return null;
  return (
    <View style={styles.strip}>
      <View
        importantForAccessibility="no-hide-descendants"
        style={
          sentence === undefined &&
          size === "title" &&
          (stacked ? styles.stacked : styles.row)
        }
      >
        {sentence === undefined ? (
          <>
            {labelText}
            {figure}
          </>
        ) : (
          <>
            {labelText}
            <Animated.View style={fade}>
              <Sentence sentence={sentence} kind={kind} color={words} />
            </Animated.View>
          </>
        )}
      </View>
      <View
        accessible
        accessibilityLiveRegion="polite"
        accessibilityLabel={spoken}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

/** Words upright in `color`; amounts in the money font of `kind`. */
function Sentence({
  sentence,
  kind,
  color,
}: {
  sentence: string;
  kind: AmountKind;
  color: string;
}) {
  const words = textStyle("bodyMedium");
  const money = amountTextStyle("small", kind);
  const figure = {
    fontFamily: money.fontFamily,
    letterSpacing: money.letterSpacing,
    fontVariant: money.fontVariant,
  };
  return (
    <Text style={[words, { color }]}>
      {sentenceRuns(sentence).map((run, i) =>
        run.amount ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: runs of one sentence
          <Text key={i} style={figure}>
            {widenSeparators(run.text, [words, figure])}
          </Text>
        ) : (
          run.text
        ),
      )}
    </Text>
  );
}

/** `value` once it has stayed the same for `SETTLE_MS`. */
function useSettled(value: string): string {
  const [settled, setSettled] = useState(value);
  const settler = useRef<Settler<string> | null>(null);
  settler.current ??= createSettler(SETTLE_MS, setSettled);
  useEffect(() => {
    settler.current?.push(value);
  }, [value]);
  useEffect(() => () => settler.current?.cancel(), []);
  return settled;
}

const styles = StyleSheet.create({
  // `space.3` above (with the action area's own gap), `space.2` to the button.
  strip: { paddingTop: space[1] },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: space[2],
  },
  stacked: { flexDirection: "column", alignItems: "flex-start" },
  rowLabel: { flexShrink: 1 },
  // At the end; on a line of its own, still at the end. Money never shrinks.
  rowFigure: { marginStart: "auto", flexShrink: 0 },
  // A suffix sits on the figure's baseline, a word space after it.
  withSuffix: {
    flexDirection: "row",
    alignItems: "baseline",
    columnGap: space[1],
  },
  // At large text the suffix goes under its figure when the two don't fit.
  suffixWraps: { flexWrap: "wrap", maxWidth: "100%" },
});
