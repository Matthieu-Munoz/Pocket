// One line in Plan (pocket-components § Line row, Plan variant): group avatar,
// name, the month's planned amount in pencil, and the schedule summary as
// meta with its markers, each right after its words (`metaParts`). The
// summary stays on one line: whole segments drop (bounds, then mode, then
// day, then months) until it fits, never an ellipsis. The text and the spoken
// label come from `@pocket/shared`, as on the web. Read-only in Phase 1: the
// line editor comes later, so the row isn't a button.
import {
  type Group,
  type InstalmentView,
  lineMeta,
  maxDrop,
  type PlannedLine,
  type ScheduleContext,
  spokenLineLabel,
} from "@pocket/shared";
import { motion, size, space } from "@pocket/tokens";
import { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  type TextLayoutEvent,
  useWindowDimensions,
  View,
} from "react-native";
import { textStyle } from "../fonts";
import { MoneyText } from "../pocket/MoneyText";
import { Icon, type SymbolName } from "../system/Icon";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { GroupAvatar } from "./GroupAvatar";
import { metaParts } from "./meta-parts";

/** At 130% font scale and above, the amount moves under the name (03-typography § Scaling). */
const STACK_AT_FONT_SCALE = 1.3;

export function PlanLineRow({
  planned,
  group,
  options,
  divider,
  onPress,
  instalment = null,
}: {
  planned: PlannedLine;
  group: Group;
  options: ScheduleContext;
  /**
   * A _paiement en plusieurs fois_: its compact progress (_2 paiements sur
   * 4_) is the meta (plan.md § Instalment purchase).
   */
  instalment?: InstalmentView | null;
  /** A hairline under the row, inset to the text (Plan's long lists). */
  divider: boolean;
  /** Opens the line editor (the whole row is the button). */
  onPress?: () => void;
}) {
  const theme = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const meta = lineMeta(planned, options);
  // Reset the fitting whenever the text or the width changes.
  const fitKey = `${meta.text}|${width}|${fontScale}`;
  const [fit, setFit] = useState({ key: fitKey, drop: 0 });
  const drop = fit.key === fitKey ? fit.drop : 0;
  const shown = metaParts(meta, drop);

  const onMetaLayout = (e: TextLayoutEvent) => {
    if (e.nativeEvent.lines.length > 1 && drop < maxDrop(meta))
      setFit({ key: fitKey, drop: drop + 1 });
  };

  const muted = theme.colors.onSurfaceVariant;
  const stacked = fontScale >= STACK_AT_FONT_SCALE;
  const amount = (
    <MoneyText
      cents={planned.planned + planned.carried}
      kind="planned"
      amountStyle="body"
    />
  );

  return (
    <Pressable
      accessible
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={
        instalment
          ? `${spokenLineLabel(planned, options).replace(/\.$/, "")}, ${instalment.title}.`
          : spokenLineLabel(planned, options)
      }
      disabled={!onPress}
      onPress={onPress}
      android_ripple={
        onPress
          ? {
              color: withOpacity(
                theme.colors.onSurface,
                motion.stateLayer.pressed,
              ),
            }
          : undefined
      }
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
        {instalment ? (
          <Text style={[textStyle("bodyMedium"), { color: muted }]}>
            {instalment.title}
          </Text>
        ) : (
          <View style={styles.metaRow}>
            <Text
              onTextLayout={onMetaLayout}
              style={[textStyle("bodyMedium"), styles.meta, { color: muted }]}
            >
              {shown.lead}
            </Text>
            {shown.modeIcon ? <MetaIcon name={shown.modeIcon} /> : null}
            {shown.rest ? (
              <Text
                onTextLayout={onMetaLayout}
                style={[textStyle("bodyMedium"), styles.meta, { color: muted }]}
              >
                {shown.rest}
              </Text>
            ) : null}
            {shown.icons.map((icon) => (
              <MetaIcon key={icon} name={icon} />
            ))}
          </View>
        )}
      </View>
      {divider ? (
        <View
          style={[styles.divider, { backgroundColor: theme.pocket.divider }]}
        />
      ) : null}
    </Pressable>
  );
}

/** A meta icon: 18dp, `onSurfaceVariant`, decorative (the words are spoken). */
function MetaIcon({ name }: { name: SymbolName }) {
  const { colors } = useTheme();
  return (
    <View style={styles.metaIcon}>
      <Icon
        name={name}
        size={size.iconInline}
        color={colors.onSurfaceVariant}
      />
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
  metaRow: { flexDirection: "row", alignItems: "center" },
  meta: { flexShrink: 1 },
  metaIcon: { marginLeft: space[1] },
  // 1dp, inset 72dp: under the text, not the avatar.
  divider: {
    position: "absolute",
    left: space[4] + size.avatar + space[4],
    right: 0,
    bottom: 0,
    height: 1,
  },
});
