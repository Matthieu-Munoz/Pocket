// Pocket's button (pocket-controls § Buttons): a pill, `size.button` tall in a
// 48dp target, `labelLarge` label, `space.4` padding, a 20dp icon. Primary
// and secondary sit on a press base and press down into it; tonal and text
// don't. The 48dp target is the pressable's own layout, not hitSlop, so a
// wrapper that hugs the button can't shrink it (`target-layout.ts`).
// Loading: the progress indicator takes the icon's place and the label stays;
// without an icon it takes the label's place at the same width (as on web);
// each cross-fades with what it replaces on `effectsFast`.
// Under Remove animations it is a static arc (06-motion § Button progress).
// A button that opens a menu (`menu`, Comptes' _+ Ajouter ▾_, AM17) ends on
// `expand_more`, which turns while it is open; TalkBack says _menu_ and whether it is open.
// One that opens what is under it (`expanded`, _Plus d’options_) leads with
// the same chevron.
import { motion, size, space } from "@pocket/tokens";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { objectTextStyle, textFamily, textStyle } from "../fonts";
import { EXIT, fadeFor } from "../motion";
import { widenSeparators } from "../pocket/MoneyText";
import { useTheme } from "../theme";
import {
  BAR_ACTION_END,
  BUTTON_METRICS,
  type ButtonTone,
  type ButtonVariant,
  buttonLook,
} from "./button-look";
import { Chevron } from "./Chevron";
import { Icon, type SymbolName } from "./Icon";
import { PressBase } from "./PressBase";
import { BUTTON_TARGET } from "./target-layout";
import { useReducedMotion } from "./useReducedMotion";

export type { ButtonTone, ButtonVariant };

const SWAP = fadeFor(motion.expressive.effectsFast);

/** The progress and what it stands for, one fading as the other comes in. */
function usePending(pending: boolean) {
  const [drawn, setDrawn] = useState(pending);
  if (pending && !drawn) setDrawn(true);
  const shown = useSharedValue(pending ? 1 : 0);
  const was = useRef(pending);
  useEffect(() => {
    if (was.current === pending) return;
    was.current = pending;
    shown.value = withSpring(pending ? 1 : 0, SWAP);
    if (pending) return;
    const timer = setTimeout(() => setDrawn(false), EXIT.duration);
    return () => clearTimeout(timer);
  }, [pending, shown]);
  const over = useAnimatedStyle(() => ({ opacity: shown.value }));
  const under = useAnimatedStyle(() => ({ opacity: 1 - shown.value }));
  return { drawn, over, under };
}

export type ButtonProps = {
  variant: ButtonVariant;
  label: string;
  icon?: SymbolName;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  /** `onBrand`: a text button on the hero card (pocket-controls § On a brand surface). */
  tone?: ButtonTone;
  /** Full width (Android forms and sheets). Default false. */
  fullWidth?: boolean;
  /**
   * On a Pocket object or in its sheet (a slip, a line's panel): the label at
   * 15/550, more room at its sides.
   */
  object?: boolean;
  /**
   * At the foot of a first-run screen (setup's steps, the tour): 48 high, 24
   * at its sides (a text button's 12), its label 16/550. With `object`, in one
   * of their sheets: the same size, the label staying 15/550.
   */
  foot?: boolean;
  /** Opens a menu: a trailing `expand_more`, said as a menu, open or not. */
  menu?: { expanded: boolean };
  /** Opens what is under it: a leading `expand_more` that turns, said open or not. */
  expanded?: boolean;
  /** When the visible label isn't enough (_Ajouter une ligne dans Logement_). */
  accessibilityLabel?: string;
  /**
   * A text button on a column's edge (web's AM18 flush): under a column of
   * text (`start`) or ending its row (`end`, FX-10). Its pill's padding on
   * that side sits out in the margin, so the label is on the text's edge.
   * The 48dp target and the state layer keep their size.
   */
  flush?: "start" | "end";
  /**
   * A screen header's action (_+ Ligne_, the locks' `.top .btn.newl`): the
   * lock's tighter pill, ending on the content column (FX-04). The header's
   * own end padding (`space.1`) is an icon button's, whose glyph ends there.
   */
  bar?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Button({
  variant,
  label,
  icon,
  onPress,
  disabled = false,
  loading = false,
  tone = "default",
  fullWidth = false,
  object = false,
  foot = false,
  menu,
  expanded = menu?.expanded,
  accessibilityLabel,
  flush,
  bar = false,
  style,
  testID,
}: ButtonProps) {
  const theme = useTheme();
  const look = buttonLook(variant, theme, disabled, tone);
  const text = variant === "text";
  const side = foot
    ? space[text ? 3 : 6]
    : object
      ? text
        ? space[2] + space.half
        : 18
      : BUTTON_METRICS.paddingHorizontal;
  const labelStyle = [
    textStyle("labelLarge"),
    object && styles.objectLabel,
    foot && !object && styles.footLabel,
  ];
  const reduced = useReducedMotion();
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    if (!loading) {
      setDelayed(false);
      return;
    }
    const timer = setTimeout(() => setDelayed(true), motion.budget.pending);
    return () => clearTimeout(timer);
  }, [loading]);
  const pending = loading && delayed;
  const swap = usePending(pending);
  const leads = icon !== undefined || (expanded !== undefined && !menu);
  const progress = reduced ? (
    <StaticArc color={look.content} />
  ) : (
    <ActivityIndicator size={size.buttonProgress} color={look.content} />
  );
  return (
    <PressBase
      variant={variant}
      disabled={disabled}
      onPress={() => {
        if (!loading) onPress();
      }}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole={menu ? "menu" : undefined}
      accessibilityState={
        expanded === undefined ? { busy: loading } : { busy: loading, expanded }
      }
      stateLayer={look.stateLayer ?? undefined}
      focusColor={tone === "onBrand" ? look.content : undefined}
      minTarget={BUTTON_TARGET}
      testID={testID}
      style={[
        fullWidth ? styles.full : styles.hug,
        flush === "start" && { marginStart: -side },
        flush === "end" && { marginEnd: -side },
        bar && { marginEnd: BAR_ACTION_END },
        style,
      ]}
      objectStyle={[
        styles.object,
        { paddingHorizontal: side },
        foot && styles.foot,
        bar && styles.bar,
        {
          backgroundColor: look.container ?? undefined,
          borderColor: look.border ?? undefined,
          borderWidth: look.border ? size.fieldBorder : 0,
        },
      ]}
    >
      <View style={[styles.row, bar && styles.barRow]}>
        {leads ? (
          <View style={styles.icon}>
            <Animated.View style={swap.under}>
              {icon ? (
                <Icon
                  name={icon}
                  size={BUTTON_METRICS.icon}
                  color={look.content}
                />
              ) : (
                <Chevron
                  open={expanded === true}
                  size={BUTTON_METRICS.icon}
                  color={look.content}
                />
              )}
            </Animated.View>
            {swap.drawn ? (
              <Animated.View style={[styles.progress, swap.over]}>
                {progress}
              </Animated.View>
            ) : null}
          </View>
        ) : null}
        <Animated.Text
          style={[
            labelStyle,
            styles.label,
            { color: look.content },
            pending && !leads ? styles.hidden : null,
            leads ? null : swap.under,
          ]}
        >
          {/* An amount in a label (_Viser 3 000 €_) widens as amounts do (RC8). */}
          {widenSeparators(label, labelStyle)}
        </Animated.Text>
        {menu ? (
          <Chevron
            open={menu.expanded}
            size={BUTTON_METRICS.icon}
            color={look.content}
          />
        ) : null}
      </View>
      {swap.drawn && !leads ? (
        <Animated.View style={[styles.progress, swap.over]}>
          {progress}
        </Animated.View>
      ) : null}
    </PressBase>
  );
}

const styles = StyleSheet.create({
  full: { alignSelf: "stretch" },
  hug: { alignSelf: "flex-start" },
  object: {
    minHeight: size.button,
    justifyContent: "center",
    alignItems: "center",
  },
  bar: {
    paddingHorizontal: undefined,
    paddingStart: space[2],
    paddingEnd: space[3],
  },
  barRow: { gap: space[1] },
  objectLabel: objectTextStyle("label"),
  foot: { minHeight: size.touchTarget },
  footLabel: { ...objectTextStyle("name"), fontFamily: textFamily(550) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: BUTTON_METRICS.gap,
  },
  icon: {
    width: BUTTON_METRICS.icon,
    height: BUTTON_METRICS.icon,
    alignItems: "center",
    justifyContent: "center",
  },
  // A label too long for its line (200 % font) wraps between words, each
  // line centered as a one-line label is, instead of running past the edge.
  label: { flexShrink: 1, textAlign: "center" },
  hidden: { opacity: 0 },
  progress: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
});

/** Three quarters of a circle, still: the progress indicator without motion. */
function StaticArc({ color }: { color: string }) {
  const d = size.buttonProgress;
  const stroke = 2;
  const r = (d - stroke) / 2;
  const c = d / 2;
  return (
    <Svg
      width={d}
      height={d}
      viewBox={`0 0 ${d} ${d}`}
      testID="button-progress-static"
    >
      <Path
        d={`M ${c} ${c - r} A ${r} ${r} 0 1 1 ${c - r} ${c}`}
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}
