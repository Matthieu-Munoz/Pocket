// The likely lines (pocket-components § Line picker): Pocket filter chips
// with the group's 24dp avatar, wrapping in two rows at most (never a
// sideways scroll); chips that don't fit drop from the end and _Autre…_
// always stays. Single choice: tapping the selected chip deselects it. A due
// chip shows its planned amount. Under them, _Hors plan si aucune ligne
// n’est choisie_ until one is chosen.
import { formatMoney, type Id, type LikelyLine } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { type ReactNode, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { GroupAvatar } from "../plan/GroupAvatar";
import { Chip } from "../system/Chip";
import { Icon } from "../system/Icon";
import { useTheme } from "../theme";
import { ADD_COPY } from "./copy";
import { chipSpoken, fitVisibleChips, visibleChips } from "./lines";

type GroupLook = { icon: string; color: string };

export type LineChipsProps = {
  chips: LikelyLine[];
  selectedId: Id | null;
  groupOf: (groupId: Id) => GroupLook | undefined;
  /** Edit mode on an operation with a line: _Hors plan_ first, to remove it. */
  showUnplanned: boolean;
  /** No line at all for this mode: the empty sentence instead of the chips. */
  empty: boolean;
  onSelect: (chip: LikelyLine | null) => void;
  onOther: () => void;
  /** Transfer mode: no _Autre…_ and no caption. */
  transfer: boolean;
};

/**
 * One TalkBack node per chip with Add's own label (state and plan); the
 * chip's pressable stays the touch target.
 */
function Spoken({
  label,
  selected,
  onPress,
  children,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      accessibilityActions={[{ name: "activate" }]}
      onAccessibilityAction={onPress}
    >
      {children}
    </View>
  );
}

function chipLabel(chip: LikelyLine): string {
  return chip.due
    ? `${chip.line.name} ${formatMoney(chip.planned)}`
    : chip.line.name;
}

export function LineChips({
  chips,
  selectedId,
  groupOf,
  showUnplanned,
  empty,
  onSelect,
  onOther,
  transfer,
}: LineChipsProps) {
  const theme = useTheme();
  const [rowWidth, setRowWidth] = useState(0);
  const [widths, setWidths] = useState<Record<string, number>>({});
  const measure = (key: string) => (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    setWidths((prev) => (prev[key] === w ? prev : { ...prev, [key]: w }));
  };

  if (empty && !transfer) {
    return (
      <View style={styles.block}>
        <Text
          style={[
            textStyle("bodyMedium"),
            { color: theme.colors.onSurfaceVariant },
          ]}
        >
          {ADD_COPY.noLines}
        </Text>
      </View>
    );
  }

  const avatar = (chip: LikelyLine) => (on: boolean) => {
    const group = groupOf(chip.line.groupId);
    return group ? (
      <GroupAvatar
        group={{ icon: on ? "check" : group.icon, color: group.color } as never}
        size="chip"
      />
    ) : null;
  };

  const all = chips.map((chip) => ({ key: chip.line.id, chip }));
  const known =
    all.every((c) => widths[c.key] !== undefined) && widths.other !== undefined;
  // Measured as they show: the selected chip swapped into the last place
  // counts with its own width.
  const visible =
    transfer || !known || rowWidth === 0
      ? visibleChips(chips, chips.length, selectedId)
      : fitVisibleChips({
          chips,
          selectedId,
          widthOf: (id) => widths[id] ?? 0,
          unplannedWidth: showUnplanned ? (widths.unplanned ?? 0) : null,
          otherWidth: widths.other ?? 0,
          rowWidth,
          gap: space[2],
        });
  const shown = visible.map((chip) => ({ key: chip.line.id, chip }));

  const unplannedChip = (
    <Chip
      label={ADD_COPY.unplanned}
      selected={selectedId === null}
      leading={
        <Icon name="block" size={18} color={theme.colors.onSurfaceVariant} />
      }
      onPress={() => onSelect(null)}
    />
  );
  const lineChip = (chip: LikelyLine) => (
    <Chip
      label={chipLabel(chip)}
      selected={chip.line.id === selectedId}
      avatar={avatar(chip)}
      onPress={() => onSelect(chip.line.id === selectedId ? null : chip)}
      testID={`line-${chip.line.name}`}
    />
  );
  const otherChip = (
    <Chip label={ADD_COPY.other} onPress={onOther} testID="line-other" />
  );

  return (
    <View style={styles.block}>
      {/* Off-screen copies, measured once, decide how many chips fit two rows. */}
      <View
        style={styles.measure}
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
      >
        {showUnplanned ? (
          <View onLayout={measure("unplanned")}>{unplannedChip}</View>
        ) : null}
        {all.map(({ key, chip }) => (
          <View key={key} onLayout={measure(key)}>
            {lineChip(chip)}
          </View>
        ))}
        <View onLayout={measure("other")}>{otherChip}</View>
      </View>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={ADD_COPY.lineGroup}
        style={styles.wrap}
        onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}
      >
        {showUnplanned ? (
          <Spoken
            label={
              selectedId === null
                ? `${ADD_COPY.unplanned}, ${ADD_COPY.selected}`
                : ADD_COPY.unplanned
            }
            selected={selectedId === null}
            onPress={() => onSelect(null)}
          >
            {unplannedChip}
          </Spoken>
        ) : null}
        {shown.map(({ key, chip }) => (
          <Spoken
            key={key}
            label={chipSpoken(chip, chip.line.id === selectedId)}
            selected={chip.line.id === selectedId}
            onPress={() => onSelect(chip.line.id === selectedId ? null : chip)}
          >
            {lineChip(chip)}
          </Spoken>
        ))}
        {transfer ? null : otherChip}
      </View>
      {!transfer && selectedId === null ? (
        <Text
          style={[
            textStyle("bodySmall"),
            styles.caption,
            { color: theme.pocket.pencil },
          ]}
        >
          {ADD_COPY.unplannedCaption}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { paddingHorizontal: space[4] },
  wrap: { flexDirection: "row", flexWrap: "wrap", columnGap: space[2] },
  measure: {
    position: "absolute",
    opacity: 0,
    flexDirection: "row",
    left: 0,
    top: 0,
    width: 10000,
  },
  caption: { marginTop: space[1] },
});
