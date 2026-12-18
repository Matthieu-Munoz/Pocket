// Pocket's button (pocket-controls § Buttons): a pill, `size.button` tall in a
// 48dp target, `labelLarge` label, `space.4` padding, a 20dp icon. Primary
// and secondary sit on a press base and press down into it; tonal and text
// don't. The 48dp target is the pressable's own layout, not hitSlop, so a
// wrapper that hugs the button can't shrink it (`target-layout.ts`).
// Loading: the progress indicator takes the icon's place and the label stays;
// without an icon it takes the label's place at the same width (as on web).
// Under Remove animations it is a static arc (06-motion § Button progress).
// A button that opens a menu (`menu`, Comptes' _+ Ajouter ▾_, AM17) ends on
// `expand_more`; TalkBack says _menu_ and whether it is open.
import { motion, size, space } from "@pocket/tokens";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import { objectTextStyle, textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { useTheme } from "../theme";
import {
  BAR_ACTION_END,
  BUTTON_METRICS,
  type ButtonTone,
  type ButtonVariant,
  buttonLook,
} from "./button-look";
import { Icon, type SymbolName } from "./Icon";
import { PressBase } from "./PressBase";
import { BUTTON_TARGET } from "./target-layout";
import { useReducedMotion } from "./useReducedMotion";

export type { ButtonTone, ButtonVariant };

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
  /** Opens a menu: a trailing `expand_more`, said as a menu, open or not. */
  menu?: { expanded: boolean };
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
  menu,
  accessibilityLabel,
  flush,
  bar = false,
  style,
  testID,
}: ButtonProps) {
  const theme = useTheme();
  const look = buttonLook(variant, theme, disabled, tone);
  const side =
    object && variant === "text"
      ? space[2] + space.half
      : BUTTON_METRICS.paddingHorizontal;
  const labelStyle = [textStyle("labelLarge"), object && styles.objectLabel];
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
        menu ? { busy: loading, expanded: menu.expanded } : { busy: loading }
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
        object && {
          paddingHorizontal: variant === "text" ? side : 18,
        },
        bar && styles.bar,
        {
          backgroundColor: look.container ?? undefined,
          borderColor: look.border ?? undefined,
          borderWidth: look.border ? size.fieldBorder : 0,
        },
      ]}
    >
      <View style={[styles.row, bar && styles.barRow]}>
        {icon ? (
          <View style={styles.icon}>
            {pending ? (
              progress
            ) : (
              <Icon
                name={icon}
                size={BUTTON_METRICS.icon}
                color={look.content}
              />
            )}
          </View>
        ) : null}
        <Text
          style={[
            labelStyle,
            styles.label,
            { color: look.content },
            pending && !icon ? styles.hidden : null,
          ]}
        >
          {/* An amount in a label (_Viser 3 000 €_) widens as amounts do (RC8). */}
          {widenSeparators(label, labelStyle)}
        </Text>
        {menu ? (
          <Icon
            name="expand_more"
            size={BUTTON_METRICS.icon}
            color={look.content}
          />
        ) : null}
      </View>
      {pending && !icon ? (
        <View style={styles.progress}>{progress}</View>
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
    paddingHorizontal: BUTTON_METRICS.paddingHorizontal,
  },
  bar: {
    paddingHorizontal: undefined,
    paddingStart: space[2],
    paddingEnd: space[3],
  },
  barRow: { gap: space[1] },
  objectLabel: objectTextStyle("label"),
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
