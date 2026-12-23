// A line or a folded group as Plan draws it (plan.md § Lines; Plan lock
// `.bar`): a bar in its group's track, filled to its share, the group's icon,
// the name with its hint in pencil, the planned amount; the bars of a group
// touch, only the group's ends round. Plan's board and setup's _Lignes_ step
// draw the same bar (audit AP-20, RC16).
import type { Group } from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import type { ReactNode, Ref } from "react";
import {
  type HostInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { SlantedLevel } from "../objects/SlantedLevel";
import { MoneyInText } from "../pocket/MoneyInText";
import { Chevron } from "../system/Chevron";
import { CrossFade } from "../system/CrossFade";
import { Icon, type SymbolName } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { boardRing, boardStyle } from "./board-style";

/** Where a group's bars meet: nearly square. */
const joined = space.half;

export function PlanBar({
  group,
  name,
  hint,
  amount,
  spoken,
  level,
  first,
  last,
  outline = false,
  future = false,
  expanded,
  own,
  onPress,
  onLongPress,
  focusTarget,
  children,
}: {
  group: Group;
  name: string;
  /** In pencil after the name: _le 5_, _3 lignes_. */
  hint?: string | null;
  /** The planned amount, already in words (`formatMoney`, `euros`). */
  amount: string;
  /** What TalkBack says for the whole bar. */
  spoken: string;
  /** The fill, 0..1. */
  level: number;
  first: boolean;
  last: boolean;
  /** A line not counted this month: an outline, no fill. */
  outline?: boolean;
  /** A future month: the fill faded. */
  future?: boolean;
  /** A folded group's state; undefined on a line. */
  expanded?: boolean;
  /** Whose change a new amount is, where the screen knows (`CrossFade`). */
  own?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  focusTarget?: Ref<HostInstance | null>;
  /** Drawn over the bar (Plan's saved outline). */
  children?: ReactNode;
}) {
  const { colors, pocket, group: look, highContrast } = useTheme();
  const large = stacksAt(useWindowDimensions().fontScale);
  const tone = look(group.color);
  return (
    <RingPressable
      ref={focusTarget}
      ring={boardRing}
      accessibilityRole="button"
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      accessibilityLabel={spoken}
      onPress={onPress}
      onLongPress={onLongPress}
      android_ripple={{
        color: withOpacity(pocket.ink, motion.stateLayer.pressed),
        foreground: true,
      }}
      style={[
        styles.bar,
        {
          borderTopLeftRadius: first ? corner.small : joined,
          borderTopRightRadius: first ? corner.small : joined,
          borderBottomLeftRadius: last ? corner.small : joined,
          borderBottomRightRadius: last ? corner.small : joined,
          backgroundColor: outline ? undefined : tone.track,
          borderWidth: outline || highContrast ? size.strokeObject : 0,
          borderColor: highContrast ? pocket.ink : pocket.divider,
        },
      ]}
    >
      {outline ? null : (
        <SlantedLevel
          level={level}
          color={withOpacity(tone.fill, 0.82)}
          faded={future}
          own={own}
          plan
        />
      )}
      <Icon
        name={group.icon as SymbolName}
        size={size.iconDense}
        color={pocket.ink}
      />
      <View style={[styles.name, large && styles.stacked]}>
        <CrossFade value={`${name}  ${hint ?? ""}`} quiet style={styles.words}>
          <Text style={[boardStyle.label, { color: pocket.ink }]}>
            {name}
            {hint ? (
              <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
                {`  ${hint}`}
              </Text>
            ) : null}
          </Text>
        </CrossFade>
        <CrossFade value={amount} align={large ? "start" : "end"} own={own}>
          <MoneyInText style={[boardStyle.money, { color: pocket.ink }]}>
            {amount}
          </MoneyInText>
        </CrossFade>
      </View>
      {expanded === undefined ? null : (
        <Chevron open={expanded} color={colors.onSurfaceVariant} />
      )}
      {children}
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: size.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: space[2] + space.half,
    paddingHorizontal: space[3],
    paddingVertical: space[1] + size.hairline,
    overflow: "hidden",
  },
  name: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: space["1half"],
  },
  words: { flexShrink: 1 },
  stacked: { flexDirection: "column", alignItems: "flex-start" },
});
