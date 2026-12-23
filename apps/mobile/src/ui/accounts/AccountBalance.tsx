import {
  type AccountCorrectResponse,
  type ComptesPage,
  type ComptesView,
  COMPTES_COPY as copy,
  spokenMoney,
} from "@pocket/shared";
import { corner, motion, space, type as typography } from "@pocket/tokens";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";
import { heroFamily } from "../fonts";
import { springLayout } from "../motion";
import { figureParts } from "../objects/figure-fit";
import { Odometer, ROLL_MS } from "../objects/Odometer";
import { type HeroState, heroChange } from "../objects/roll";
import { widenSeparators } from "../pocket/MoneyText";
import { RingPressable } from "../system/RingPressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";

// Kept by _Remove animations_: then it is what every change plays.
const FADE = springLayout(
  FadeIn,
  motion.expressive.effectsDefault,
).reduceMotion(ReduceMotion.Never);
const OVERDRAW = space[3];
type Props = {
  account: NonNullable<ComptesView["everyday"]["lead"]>;
  input: ComptesPage["input"];
  focused: boolean;
  covered: boolean;
  correction: AccountCorrectResponse | null;
  /** _Corriger le solde_, on the figure itself. */
  onPress?: (() => void) | undefined;
};
type Seen = HeroState & { text: string; receipt?: string };
type Move = { kind: "roll" | "fade"; from: string; to: string };

/** Only the local adjustment can authorize travel. The store can notify the
 * page before the sheet has the result, or Undo can arrive while it closes. */
export function AccountBalance({
  account,
  input,
  focused,
  covered,
  correction,
  onPress,
}: Props) {
  const { pocket } = useTheme();
  const reduced = useReducedMotion();
  const { fontScale, width } = useWindowDimensions();
  const { balance, amount, id } = account;
  const { euros, cents } = figureParts(amount);
  const seen = useRef<Seen | null>(null);
  const [move, setMove] = useState<Move | null>(null);
  // Wheels are fixed-width strips. The still text can instead fit a narrow
  // window or a large accessibility size without ever cutting off a digit.
  const room = Math.min(540, width) - 2 * space[4];
  // Reserve two thirds of an em per character, even for narrow spaces.
  const fits =
    fontScale === 1 &&
    euros.length * Math.ceil((styles.figure.fontSize * 2) / 3) +
      cents.length * Math.ceil((styles.cents.fontSize * 2) / 3) <=
      room;
  const spoken = spokenMoney(balance);
  useLayoutEffect(() => {
    // Leave the last visible figure in memory through the sheet's exit.
    if (covered && focused) {
      setMove(null);
      return;
    }
    const before = seen.current;
    const tx = correction?.transaction;
    const month = input.month;
    seen.current = { month, amount: balance, text: amount, receipt: tx?.id };
    if (!focused || !before) {
      setMove(null);
      return;
    }
    if (before.amount === balance) return;
    AccessibilityInfo.announceForAccessibility(spoken);
    const local =
      tx &&
      tx.id !== before.receipt &&
      tx.accountId === id &&
      correction.account.balance === balance &&
      tx.amount === balance - before.amount &&
      (input.history ?? input.transactions).some(
        (t) =>
          t.id === tx.id &&
          t.type === "adjustment" &&
          t.accountId === id &&
          t.amount === tx.amount &&
          !t.deletedAt,
      );
    const change = heroChange(before, {
      month,
      amount: balance,
      key: local ? tx.id : undefined,
    });
    const roll =
      !reduced &&
      change === "roll" &&
      fits &&
      Math.sign(before.amount) === Math.sign(balance);
    setMove({ kind: roll ? "roll" : "fade", from: before.text, to: amount });
  }, [
    amount,
    balance,
    covered,
    correction,
    fits,
    focused,
    id,
    input,
    reduced,
    spoken,
  ]);
  useEffect(() => {
    if (!move) return;
    if (move.kind === "roll" && (reduced || !fits)) {
      setMove(null);
      return;
    }
    if (move.kind === "roll") {
      const timer = setTimeout(
        () => setMove((current) => (current === move ? null : current)),
        ROLL_MS,
      );
      return () => clearTimeout(timer);
    }
  }, [move, reduced, fits]);
  const active = focused && !covered && move?.to === amount ? move : null;
  const rolling = active?.kind === "roll" && fits && !reduced;
  const lineHeight = styles.figure.lineHeight + 2 * OVERDRAW;
  const figure = (
    <>
      <Animated.View
        key={active?.kind === "fade" ? amount : "ink"}
        entering={active?.kind === "fade" ? FADE : undefined}
        importantForAccessibility="no-hide-descendants"
        style={rolling && styles.hidden}
      >
        <Text
          style={[styles.figure, { color: pocket.ink }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {widenSeparators(euros, styles.figure)}
          <Text style={styles.cents}>{cents}</Text>
        </Text>
      </Animated.View>
      {rolling && (
        <View pointerEvents="none" style={styles.columns}>
          <Odometer
            from={active.from}
            to={active.to}
            euroStyle={{ ...styles.figure, color: pocket.ink, lineHeight }}
            centsStyle={{
              ...styles.figure,
              ...styles.cents,
              color: pocket.ink,
              lineHeight,
            }}
          />
        </View>
      )}
    </>
  );
  // One element either way: the wheels keep turning when a save turns the
  // press off for a moment.
  return (
    <RingPressable
      ring={{ radius: corner.small }}
      accessible
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={spoken}
      accessibilityHint={onPress ? copy.correct : undefined}
      onPress={onPress}
      disabled={!onPress}
    >
      {figure}
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  figure: {
    fontFamily: heroFamily("real"),
    fontVariant: ["tabular-nums"],
    fontSize: typography.amount.balance.fontSize,
    lineHeight: typography.amount.balance.lineHeight,
    letterSpacing: typography.amount.balance.letterSpacing,
  },
  cents: {
    fontSize: typography.amount.balanceCents.fontSize,
    letterSpacing: typography.amount.balanceCents.letterSpacing,
  },
  hidden: { opacity: 0 },
  columns: { ...StyleSheet.absoluteFill, top: -OVERDRAW, bottom: -OVERDRAW },
});
