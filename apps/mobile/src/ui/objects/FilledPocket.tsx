// A pot as a small pocket filled up to its goal (pocket-objects § Filled
// pocket). Three to a row, two from 160 % text. Pressed, its ripple
// (`home.objects.press`).
import type { FilledPocketView, Id } from "@pocket/shared";
import { pocketPath } from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { useId } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { ClipPath, Defs, G, Path, Rect } from "react-native-svg";
import { amountTextStyle, textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { Button } from "../system/Button";
import { Icon, type SymbolName } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";

const W = size.potPocketWidth;
const H = size.potPocketHeight;
const BODY = pocketPath({ width: W, height: H, topRadius: 10, depth: 30 });
const TWO_A_ROW_AT = 1.6;

export type FilledPocketsProps = {
  pots: readonly FilledPocketView[];
  /** _Toutes les poches (9)_, when there are more. */
  all?: string | null;
  onPot: (id: Id) => void;
  onAll?: () => void;
  /** A yellow lid on a pot that reached its goal. Off by default. */
  lids?: boolean;
};

export function FilledPockets({
  pots,
  all,
  onPot,
  onAll,
  lids = false,
}: FilledPocketsProps) {
  const { fontScale } = useWindowDimensions();
  const columns = Math.round(fontScale * 100) >= TWO_A_ROW_AT * 100 ? 2 : 3;
  return (
    <View style={styles.pots}>
      <View style={styles.grid}>
        {pots.map((pot) => (
          <View key={pot.id} style={{ width: `${100 / columns}%` }}>
            <FilledPocket view={pot} lid={lids} onPress={() => onPot(pot.id)} />
          </View>
        ))}
      </View>
      {all && onAll ? (
        <Button variant="text" label={all} onPress={onAll} />
      ) : null}
    </View>
  );
}

export type FilledPocketProps = {
  view: FilledPocketView;
  onPress: () => void;
  lid?: boolean;
};

export function FilledPocket({
  view,
  onPress,
  lid = false,
}: FilledPocketProps) {
  const theme = useTheme();
  const { colors, pocket, highContrast } = theme;
  const group = theme.group(view.color);
  const id = `pot${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const amount = amountTextStyle("pot", "real");
  const top = H * (1 - view.level);
  const later =
    view.laterLevel === undefined ? null : H * (1 - view.laterLevel);
  return (
    <RingPressable
      ring={{ radius: corner.slip, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={view.spoken}
      android_ripple={{
        color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
      }}
      onPress={onPress}
      style={styles.pot}
    >
      <View style={styles.pocket}>
        <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
          <Defs>
            <ClipPath id={id}>
              <Path d={BODY} />
            </ClipPath>
          </Defs>
          <G clipPath={`url(#${id})`}>
            <Rect width={W} height={H} fill={group.container} />
            {view.level > 0 ? (
              <Rect y={top} width={W} height={H} fill={group.fill} />
            ) : null}
            {/* On the level, not in it: a full pot's is out of its body. */}
            {view.level > 0 ? (
              <Rect
                y={top - space.half}
                width={W}
                height={space.half}
                fill={group.edge}
              />
            ) : null}
            {later === null ? null : (
              <Path
                d={`M0 ${later}H${W}`}
                stroke={group.edge}
                strokeWidth={size.fieldBorder}
                strokeDasharray={[3, 3]}
              />
            )}
          </G>
          {highContrast ? (
            <Path
              d={BODY}
              fill="none"
              stroke={pocket.pencilLine}
              strokeWidth={size.fieldBorder}
            />
          ) : null}
        </Svg>
        {lid && view.level >= 1 ? (
          <View style={[styles.lid, { backgroundColor: pocket.heroSwipe }]} />
        ) : null}
        <Icon name={view.icon as SymbolName} color={group.onContainer} />
      </View>
      <Text
        style={[
          textStyle("bodyMedium"),
          styles.name,
          { color: colors.onSurface },
        ]}
      >
        {view.name}
      </Text>
      <Text style={[amount, styles.amount, { color: colors.onSurface }]}>
        {widenSeparators(view.amount, amount)}
      </Text>
      <Text
        style={[textStyle("bodyMedium"), styles.goal, { color: pocket.pencil }]}
      >
        {widenSeparators(view.goal, textStyle("bodyMedium"))}
      </Text>
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  pots: { gap: space[2] },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: space[3] },
  pot: {
    alignItems: "center",
    marginHorizontal: size.objectGap / 2,
    borderRadius: corner.slip,
    overflow: "hidden",
  },
  pocket: {
    width: W,
    height: H,
    marginBottom: space[2],
    alignItems: "center",
    justifyContent: "center",
  },
  lid: {
    position: "absolute",
    top: 0,
    left: space["1half"],
    right: space["1half"],
    height: space["1half"],
    borderRadius: corner.full,
    transform: [{ rotate: "-2deg" }],
  },
  name: { lineHeight: 18, textAlign: "center" },
  amount: { textAlign: "center" },
  goal: { fontSize: 13, lineHeight: 17, textAlign: "center" },
});
