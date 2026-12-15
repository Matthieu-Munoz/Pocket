// Pocket's radio group (pocket-controls § Radio button): 20dp rings with a
// 2dp border; the chosen one Encre with a 10dp dot that scales in on
// spring.spatial.fast (06-motion § Touch reactions). Reduced motion: the dot
// cross-fades at full size. TalkBack hears a radio group named by `legend`;
// a group without one (the line editor's amount scope, right under the field
// it qualifies) shows no heading. A group that replaces the control TalkBack
// was on (the line editor's _Changer_) sets `focusOnMount`: focus lands on the
// chosen option once it is on screen.
import { corner, motion, size, space } from "@pocket/tokens";
import { type ReactNode, useCallback, useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  interpolateColor,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { springFor, springLayout } from "../motion";
import { widenSeparators } from "../pocket/MoneyText";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { haptic } from "./haptics";
import { Icon, type SymbolName } from "./Icon";
import { RingPressable } from "./RingPressable";
import { checkLook, choiceCardLook } from "./selection-look";
import { useReducedMotion } from "./useReducedMotion";

const DOT_SPRING = springFor(motion.expressive.spatialFast);
/** Leaving, the dot shrinks without the bounce, which would flip it through 0. */
const DOT_OUT = springFor(motion.standard.spatialFast);
/** The reduced form's fade, run here even under Remove animations. */
const DOT_FADE = {
  ...springFor(motion.expressive.effectsFast),
  reduceMotion: ReduceMotion.Never,
};
const RING = size.radio;
const DOT = size.radioDot;

export type RadioOption<V extends string> = {
  value: V;
  label: string;
  description?: string;
  /** The description as TalkBack says it (its figures in words), when they differ. */
  descriptionSpoken?: string;
  icon?: SymbolName;
  /** A leading mark after the ring (an avatar), decorative. */
  leading?: ReactNode;
  /** A trailing figure in pencil (_105 € disponibles_): at the end, under the label from 130 %. */
  trailing?: string;
  /** The option's spoken label when the visible one isn't enough. */
  spoken?: string;
  disabled?: boolean;
  /**
   * The card variant only: what shows inside the card once it is chosen
   * (the leftover choice's pot select), under the consequence line.
   */
  content?: ReactNode;
};

export type RadioGroupProps<V extends string> = {
  legend: string;
  /** A line under the legend (`bodySmall`, `onSurfaceVariant`). */
  supportingText?: string;
  /**
   * The legend is spoken but not drawn, when the field just above already
   * names the choice (the line editor's scope under _Montant_).
   */
  legendHidden?: boolean;
  /** Every option disabled (a save running). */
  disabled?: boolean;
  options: readonly RadioOption<V>[];
  value: V | null;
  onChange: (value: V) => void;
  errorText?: string | null;
  /**
   * `card`: each option an outlined card, the whole card the target
   * (pocket-components § Leftover choice); `list` (default): plain rows.
   */
  variant?: "list" | "card";
  /**
   * Accessibility focus goes to the chosen option (else the first) once it
   * is on screen, once: the group opened in place of the control TalkBack
   * was on (plan.md § Line editor, _Changer_).
   */
  focusOnMount?: boolean;
  testID?: string;
};

export function RadioGroup<V extends string>({
  legend,
  supportingText,
  legendHidden = false,
  disabled = false,
  options,
  value,
  onChange,
  errorText,
  variant = "list",
  focusOnMount = false,
  testID,
}: RadioGroupProps<V>) {
  const theme = useTheme();
  const Option = variant === "card" ? RadioCard : Radio;
  const focusOnce = useFocusOnce();
  const chosen = options.findIndex((o) => o.value === value);
  const focused = focusOnMount ? Math.max(chosen, 0) : -1;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={legend}
      testID={testID}
      style={[styles.group, variant === "card" && styles.cards]}
    >
      {legendHidden ? null : (
        <Text
          importantForAccessibility="no"
          style={[textStyle("labelLarge"), { color: theme.colors.onSurface }]}
        >
          {legend}
        </Text>
      )}
      {supportingText ? (
        <Text
          importantForAccessibility="no"
          style={[
            textStyle("bodySmall"),
            { color: theme.colors.onSurfaceVariant },
          ]}
        >
          {supportingText}
        </Text>
      ) : null}
      {options.map((option, i) => (
        <Option
          key={option.value}
          option={disabled ? { ...option, disabled: true } : option}
          selected={option.value === value}
          focusRef={i === focused ? focusOnce : undefined}
          onSelect={() => {
            if (option.value === value) return;
            haptic("segmentTick");
            onChange(option.value);
          }}
        />
      ))}
      {errorText ? (
        <View accessibilityLiveRegion="polite" style={styles.error}>
          <Icon
            name="error"
            size={size.iconInline}
            color={theme.colors.error}
          />
          <Text style={[textStyle("bodySmall"), { color: theme.colors.error }]}>
            {errorText}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * A ref that gives the first view it gets accessibility focus, a frame later
 * (once the native view is laid out); later views (the choice moving) don't.
 */
function useFocusOnce() {
  const done = useRef(false);
  return useCallback((view: HostInstance | null) => {
    if (!view || done.current) return;
    done.current = true;
    requestAnimationFrame(() =>
      AccessibilityInfo.sendAccessibilityEvent(view, "focus"),
    );
  }, []);
}

type OptionProps<V extends string> = {
  option: RadioOption<V>;
  selected: boolean;
  onSelect: () => void;
  /** Set on the option that takes focus when the group mounts. */
  focusRef?: (view: HostInstance | null) => void;
};

function Radio<V extends string>({
  option,
  selected,
  onSelect,
  focusRef,
}: OptionProps<V>) {
  const theme = useTheme();
  const disabled = option.disabled === true;
  const text = disabled
    ? withOpacity(theme.colors.onSurface, motion.stateLayer.disabledContent)
    : theme.colors.onSurface;
  // From 130 % the figure goes under the name, which keeps the row's width.
  const stacked = stacksAt(useWindowDimensions().fontScale);
  const trailing = option.trailing ? (
    <Text
      style={[
        amountTextStyle("small", "planned"),
        stacked ? null : styles.trailing,
        { color: theme.pocket.pencil },
      ]}
    >
      {widenSeparators(option.trailing, amountTextStyle("small", "planned"))}
    </Text>
  ) : null;
  return (
    <RingPressable
      ring={{ radius: corner.small, inside: true }}
      ref={focusRef}
      onPress={onSelect}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={option.spoken ?? option.label}
      accessibilityHint={option.descriptionSpoken ?? option.description}
      accessibilityState={{ checked: selected, disabled }}
      android_ripple={{
        color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
      }}
      style={styles.row}
    >
      <RadioRing selected={selected} disabled={disabled} />
      {option.icon ? (
        <Icon name={option.icon} color={theme.colors.onSurfaceVariant} />
      ) : null}
      {option.leading ?? null}
      <View style={styles.text}>
        <Text style={[textStyle("bodyLarge"), { color: text }]}>
          {option.label}
        </Text>
        {option.description ? (
          <Text
            style={[
              textStyle("bodyMedium"),
              { color: theme.colors.onSurfaceVariant },
            ]}
          >
            {option.description}
          </Text>
        ) : null}
        {stacked ? trailing : null}
      </View>
      {stacked ? null : trailing}
    </RingPressable>
  );
}

/** The 20dp ring in its 48dp target, the dot scaling in when chosen. */
function RadioRing({
  selected,
  disabled,
}: {
  selected: boolean;
  disabled: boolean;
}) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const look = checkLook(selected, disabled, theme);
  const scale = useSharedValue(selected ? 1 : 0);
  const fade = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    const target = selected ? 1 : 0;
    if (reducedMotion) {
      scale.value = 1;
      fade.value = withSpring(target, DOT_FADE);
    } else {
      scale.value = withSpring(target, selected ? DOT_SPRING : DOT_OUT);
      fade.value = target;
    }
  }, [selected, reducedMotion, scale, fade]);
  const dot = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: reducedMotion ? fade.value : scale.value > 0 ? 1 : 0,
  }));
  return (
    <View style={styles.target}>
      <View
        style={[
          styles.ring,
          { borderColor: look.mark, backgroundColor: theme.pocket.field },
        ]}
      >
        <Animated.View
          style={[styles.dot, { backgroundColor: look.mark }, dot]}
        />
      </View>
    </View>
  );
}

/**
 * One option as an outlined card (pocket-components § Leftover choice): the
 * whole card is the target; selected, its fill turns `secondaryContainer`
 * (`spring.effects.fast`; at once under reduced motion) and the option's
 * `content` expands inside it, under the consequence line
 * (`spring.standard.spatial.default`; at once under reduced motion).
 */
function RadioCard<V extends string>({
  option,
  selected,
  onSelect,
  focusRef,
}: OptionProps<V>) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const disabled = option.disabled === true;
  const look = choiceCardLook(selected, disabled, theme);
  const rest = choiceCardLook(false, disabled, theme);
  const chosen = choiceCardLook(true, disabled, theme);
  const progress = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    const target = selected ? 1 : 0;
    progress.value = reducedMotion ? target : withSpring(target, CARD_FILL);
  }, [selected, reducedMotion, progress]);
  const restBorder = rest.border ?? rest.fill;
  const card = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [rest.fill, chosen.fill],
    ),
    // No border once chosen: it fades into the fill, so nothing moves.
    borderColor: interpolateColor(
      progress.value,
      [0, 1],
      [restBorder, chosen.fill],
    ),
  }));
  return (
    <Animated.View
      testID="radio-card"
      // The content expands inside the card (the card clips it as it
      // grows) and the cards below follow; reduced motion: at once.
      layout={reducedMotion ? undefined : cardExpand()}
      style={[styles.card, card]}
    >
      <RingPressable
        ring={{
          radius: corner.large,
          inside: true,
          // On the chosen fill, its content's colour (10-accessibility).
          color: selected ? look.content : undefined,
        }}
        ref={focusRef}
        onPress={onSelect}
        disabled={disabled}
        accessibilityRole="radio"
        accessibilityLabel={option.spoken ?? option.label}
        accessibilityHint={option.descriptionSpoken ?? option.description}
        accessibilityState={{ checked: selected, disabled }}
        android_ripple={{
          color: withOpacity(look.content, motion.stateLayer.pressed),
        }}
        style={styles.cardRow}
      >
        <RadioRing selected={selected} disabled={disabled} />
        <View style={styles.text}>
          <Text
            style={[
              textStyle("bodyLarge"),
              styles.cardTitle,
              { color: look.content },
            ]}
          >
            {option.label}
          </Text>
          {option.description ? (
            <Text style={[textStyle("bodyMedium"), { color: look.muted }]}>
              {option.description}
            </Text>
          ) : null}
        </View>
      </RingPressable>
      {selected && option.content ? (
        <View style={styles.cardContent}>{option.content}</View>
      ) : null}
    </Animated.View>
  );
}

const CARD_FILL = springFor(motion.expressive.effectsFast);

/** The chosen card's content expanding: `spring.standard.spatial.default` (Leftover choice, Behavior). */
function cardExpand() {
  return springLayout(LinearTransition, motion.standard.spatialDefault);
}

const styles = StyleSheet.create({
  group: { gap: space[1], alignSelf: "stretch" },
  cards: { gap: space[3] },
  card: {
    borderWidth: size.hairline,
    borderRadius: corner.large,
    overflow: "hidden",
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space[1],
    paddingVertical: space[2],
    paddingRight: space[4],
    paddingLeft: space[1],
  },
  cardTitle: { fontWeight: "500" },
  // Lined up with the title, past the ring's 48dp target.
  cardContent: {
    gap: space[2],
    paddingLeft: space[1] + size.touchTarget + space[1],
    paddingRight: space[4],
    paddingBottom: space[4],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    minHeight: size.touchTarget,
    paddingRight: space[2],
  },
  target: {
    width: size.touchTarget,
    height: size.touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  ring: {
    width: RING,
    height: RING,
    borderRadius: corner.full,
    borderWidth: size.selectionOutline,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: DOT, height: DOT, borderRadius: corner.full },
  // As the switch's text: a bare `flex: 1` keeps a long description on one
  // line inside a sheet (setup's quick line), cut at the screen's edge.
  text: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    paddingVertical: space[2],
  },
  // A long name and its figure share the row: the figure wraps, right-aligned.
  trailing: { flexShrink: 1, maxWidth: "45%", textAlign: "right" },
  error: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    paddingHorizontal: space[4],
  },
});
