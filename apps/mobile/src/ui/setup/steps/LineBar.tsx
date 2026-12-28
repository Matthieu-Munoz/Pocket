// A line of step 3 (onboarding design § Setup): Home's bar with its amount
// and its day, all on one scale. `empty`: just added, its sheet still open;
// the fill draws to its length once the sheet has gone
// (`setup.plan.add-a-usual-line`), or is there at once under reduced motion.
import { formatMoney } from "@pocket/shared";
import { corner, lock, size, space } from "@pocket/tokens";
import { type Ref, useState } from "react";
import {
  type HostInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { stacksAt } from "../../font-scale";
import { objectTextStyle, sheetAmountStyle, textFamily } from "../../fonts";
import { objectPencilStyle } from "../../objects/object-type";
import { SlantedLevel } from "../../objects/SlantedLevel";
import { widenSeparators } from "../../pocket/MoneyText";
import { CrossFade } from "../../system/CrossFade";
import { Icon, type SymbolName } from "../../system/Icon";
import { RingPressable } from "../../system/RingPressable";
import { StateLayer } from "../../system/StateLayer";
import { useReducedMotion } from "../../system/useReducedMotion";
import { useTheme } from "../../theme";
import { withOpacity } from "../../theme-map";
import type { SetupLineRow } from "../plan-rows";

export function LineBar({
  row,
  empty,
  own,
  onPress,
  ref,
}: {
  row: SetupLineRow;
  empty: boolean;
  /** It was just added here: its fill draws, however long its sheet took to go. */
  own?: boolean;
  onPress: () => void;
  ref?: Ref<HostInstance>;
}) {
  const { colors, pocket, group: look, dark, highContrast } = useTheme();
  const large = stacksAt(useWindowDimensions().fontScale);
  const reduced = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  const { line, group, icon, amount, note, outline, level, spoken } = row;
  const tone = look(group.color);
  const figure = formatMoney(amount);
  return (
    <RingPressable
      ref={ref}
      ring={{ radius: corner.small, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      layer={false}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={styles.target}
    >
      <View
        style={[
          styles.bar,
          { backgroundColor: outline ? undefined : tone.track },
        ]}
      >
        {outline ? null : (
          <SlantedLevel
            level={empty && !reduced ? 0 : level}
            color={tone.fill}
            own={own}
          />
        )}
        {outline || highContrast ? (
          <View
            pointerEvents="none"
            style={[
              styles.outline,
              {
                borderColor: highContrast
                  ? colors.onSurface
                  : withOpacity(colors.onSurface, dark ? 0.4 : 0.33),
              },
            ]}
          />
        ) : null}
        <StateLayer color={colors.onSurface} pressed={pressed} />
        <Icon
          name={icon as SymbolName}
          size={lock.size.objectIcon}
          color={colors.onSurface}
        />
        <View style={large ? styles.lines : styles.line}>
          <Text
            style={[
              styles.name,
              large ? null : styles.grows,
              { color: colors.onSurface },
            ]}
          >
            {line.name}
          </Text>
          <CrossFade
            value={`${figure} ${note}`}
            quiet
            align={large ? "start" : "end"}
            style={large ? null : styles.end}
          >
            <Text style={[AMOUNT, { color: pocket.pencil }]}>
              {widenSeparators(figure, AMOUNT)}
              {note ? <Text style={styles.note}>{` ${note}`}</Text> : null}
            </Text>
          </CrossFade>
        </View>
      </View>
    </RingPressable>
  );
}

const AMOUNT = sheetAmountStyle("body", "planned", "semiBold");
/** Each bar's target takes half the room between two. */
const HALF_GAP = size.spendingBarGap / 2;

const styles = StyleSheet.create({
  target: { paddingVertical: HALF_GAP },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.spendingBar,
    gap: lock.space.rowGap,
    paddingStart: space[3],
    paddingEnd: lock.space.card,
    paddingVertical: space[1],
    borderRadius: corner.small,
    overflow: "hidden",
  },
  outline: {
    ...StyleSheet.absoluteFill,
    borderWidth: size.strokeObject,
    borderRadius: corner.small,
  },
  line: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: lock.space.rowGap,
  },
  // From 130 % text the amount goes under the name, so neither is cut.
  lines: { flex: 1 },
  name: { ...objectTextStyle("name"), fontFamily: textFamily(550) },
  grows: { flex: 1 },
  end: { flexShrink: 0, maxWidth: "60%" },
  note: objectPencilStyle("detail"),
});
