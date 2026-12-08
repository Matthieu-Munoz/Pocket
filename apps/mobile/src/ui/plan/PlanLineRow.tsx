// One line in Plan (pocket-components § Line row, Plan variant): group avatar,
// name, the month's planned amount in pencil, and the schedule summary as
// meta with its markers. The summary stays on one line: whole segments drop
// (bounds, then mode, then day, then months) until it fits, never an ellipsis.
// Read-only in Phase 1: the line editor comes later, so the row isn't a button.
import type { Group, PlannedLine } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { useState } from "react";
import {
  StyleSheet,
  Text,
  type TextLayoutEvent,
  useWindowDimensions,
  View,
} from "react-native";
import { textStyle } from "../fonts";
import { MoneyText } from "../pocket/MoneyText";
import { Icon } from "../system/Icon";
import { useTheme } from "../theme";
import { GroupAvatar } from "./GroupAvatar";
import { lineLabel } from "./labels";
import { fitMeta, lineMeta, maxDrop, type ScheduleOptions } from "./schedule";

/** At 130% font scale and above, the amount moves under the name (03-typography § Scaling). */
const STACK_AT_FONT_SCALE = 1.3;

export function PlanLineRow({
  planned,
  group,
  options,
  divider,
}: {
  planned: PlannedLine;
  group: Group;
  options: ScheduleOptions;
  /** A hairline under the row, inset to the text (Plan's long lists). */
  divider: boolean;
}) {
  const theme = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const meta = lineMeta(planned, options);
  // Reset the fitting whenever the text or the width changes.
  const fitKey = `${meta.text}|${width}|${fontScale}`;
  const [fit, setFit] = useState({ key: fitKey, drop: 0 });
  const drop = fit.key === fitKey ? fit.drop : 0;
  const shown = fitMeta(meta, drop);

  const onMetaLayout = (e: TextLayoutEvent) => {
    if (e.nativeEvent.lines.length > 1 && drop < maxDrop(meta))
      setFit({ key: fitKey, drop: drop + 1 });
  };

  const stacked = fontScale >= STACK_AT_FONT_SCALE;
  const amount = (
    <MoneyText
      cents={planned.planned + planned.carried}
      kind="planned"
      amountStyle="body"
    />
  );

  return (
    <View
      accessible
      accessibilityLabel={lineLabel(planned, options)}
      style={styles.row}
    >
      <GroupAvatar group={group} size="row" />
      <View style={styles.text}>
        <View style={styles.nameRow}>
          <Text
            style={[
              textStyle("bodyLarge"),
              styles.name,
              { color: theme.colors.onSurface },
            ]}
          >
            {planned.line.name}
          </Text>
          {stacked ? null : amount}
        </View>
        {stacked ? amount : null}
        <View style={styles.metaRow}>
          <Text
            onTextLayout={onMetaLayout}
            style={[
              textStyle("bodyMedium"),
              styles.meta,
              { color: theme.colors.onSurfaceVariant },
            ]}
          >
            {shown.text}
          </Text>
          {shown.icons.map((icon) => (
            <Icon
              key={icon}
              name={icon}
              size={size.iconInline}
              color={theme.colors.onSurfaceVariant}
            />
          ))}
        </View>
      </View>
      {divider ? (
        <View
          style={[styles.divider, { backgroundColor: theme.pocket.divider }]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.listTwoLine,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    gap: space[4],
  },
  text: { flex: 1, gap: space.half },
  nameRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: space[4],
  },
  name: { flexShrink: 1 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: space[1] },
  meta: { flexShrink: 1 },
  // 1dp, inset 72dp: under the text, not the avatar.
  divider: {
    position: "absolute",
    left: space[4] + size.avatar + space[4],
    right: 0,
    bottom: 0,
    height: 1,
  },
});
