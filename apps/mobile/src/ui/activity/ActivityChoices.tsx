import { type Group, type Id, type Line, lineIcon } from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { Icon, type SymbolName } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { SelectedLayer } from "../system/SelectedLayer";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { ACTIVITY_COPY as C } from "./copy";
import type { RowContext } from "./days";

type Choice = { id: string; name: string; group?: Group; icon?: SymbolName };
export function Choices({
  items,
  onPick,
  selected,
  disabled,
  single,
}: {
  items: Choice[];
  onPick: (item: Choice) => void;
  selected?: string | null;
  disabled?: boolean;
  single?: boolean;
}) {
  const theme = useTheme();
  const { pocket } = theme;
  const { fontScale } = useWindowDimensions();
  return (
    <View style={styles.grid}>
      {items.map((item) => {
        const { id, name, group, icon } = item;
        const on = selected === id;
        const color = group ? theme.group(group.color) : null;
        const border = on ? 3 : 1;
        return (
          <RingPressable
            key={id}
            ring={{ radius: corner.small, inside: true }}
            accessibilityRole="button"
            accessibilityLabel={name}
            accessibilityState={{ selected: on, disabled }}
            disabled={disabled}
            onPress={() => onPick(item)}
            style={[
              styles.choice,
              {
                width: single || stacksAt(fontScale) ? "100%" : "48.5%",
                borderWidth: border,
                paddingHorizontal: on ? 9 : 11,
                borderColor: on || color ? "transparent" : pocket.divider,
                backgroundColor: color
                  ? withOpacity(color.fill, 0.5)
                  : "transparent",
                opacity: disabled ? motion.stateLayer.disabledContent : 1,
              },
            ]}
          >
            {/* The chosen one's border, over the tile's own edge. */}
            <SelectedLayer
              on={on}
              style={{
                top: -border,
                right: -border,
                bottom: -border,
                left: -border,
                borderWidth: 3,
                borderRadius: corner.small,
                borderColor: pocket.action,
              }}
            />
            <Icon
              name={(group?.icon as SymbolName) ?? icon ?? "more_horiz"}
              size={size.iconDense}
              color={pocket.ink}
            />
            <Text
              style={[textStyle("titleMedium"), { flex: 1, color: pocket.ink }]}
            >
              {name}
            </Text>
          </RingPressable>
        );
      })}
    </View>
  );
}
export function lineItems(lines: Line[], ctx: RowContext) {
  return lines
    .filter((l) => !l.archivedAt && l.kind === "spending")
    .map((line) => {
      const group = ctx.groups.get(line.groupId);
      return {
        id: line.id,
        name: line.name,
        // The tile draws the line's own icon (D14.6).
        group: group ? { ...group, icon: lineIcon(line, group) } : undefined,
      };
    });
}
export function LineChoices({
  lines,
  ctx,
  selected,
  disabled,
  except,
  onPick,
}: {
  lines: Line[];
  ctx: RowContext;
  selected?: Id | null;
  disabled?: boolean;
  except?: Id | null;
  onPick: (id: Id | null) => void;
}) {
  const items: Choice[] = lineItems(lines, ctx).filter((l) => l.id !== except);
  if (except) items.push({ id: "unplanned", name: C.unplanned });
  return (
    <Choices
      items={items}
      selected={selected}
      disabled={disabled}
      onPick={({ id }) =>
        onPick(id === "unplanned" || id === selected ? null : (id as Id))
      }
    />
  );
}
const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: space[2],
  },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.touchTarget,
    gap: space[2] + space.half,
    borderRadius: corner.small,
    paddingVertical: space["1half"],
  },
});
