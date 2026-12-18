// One line in Plan (pocket-components § Line row, Plan variant): group avatar,
// name, the month's planned amount in pencil, and the schedule summary as
// meta with its markers, each right after its words (`metaParts`). The
// summary stays on one line: whole segments drop (bounds, then mode, then
// day, then months) until it fits, never an ellipsis. The text and the spoken
// label come from `@pocket/shared`, as on the web. The whole row opens the
// line editor.
//
// Audit round (plan.md § Android layout notes, P4 and S3): `row.groupName`,
// the row stands for a one-line group, so it shows the group's name (its
// line named first in the meta when the names differ) and a long-press
// opens the editor's menu; `row.notDue`, a yearly line listed in a month it
// isn't due, its amount slot reading _29,99 € · en mars_ in pencil; `ignored`,
// a first month's line from before its start, _780 € · avant Pocket_.
import {
  FIRST_MONTH_COPY,
  formatMoney,
  type Group,
  type InstalmentView,
  type LineRowOptions,
  lineMeta,
  maxDrop,
  metaParts,
  notDueAmountText,
  type PlannedLine,
  type ScheduleContext,
  spokenLineLabel,
} from "@pocket/shared";
import { motion, size, space } from "@pocket/tokens";
import { useState } from "react";
import {
  StyleSheet,
  Text,
  type TextLayoutEvent,
  useWindowDimensions,
  View,
} from "react-native";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { GroupAvatar } from "../pocket/GroupAvatar";
import { MoneyText } from "../pocket/MoneyText";
import { Icon, type SymbolName } from "../system/Icon";
import { Pressable } from "../system/Pressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { pressAndMenu } from "./press-menu";

export function PlanLineRow({
  planned,
  group,
  options,
  divider,
  onPress,
  onLongPress,
  row,
  ignored = false,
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
  /** A one-line group's row: the editor's menu, with its _Groupe_ section (P4). */
  onLongPress?: () => void;
  /** A one-line group's row (`groupName`), a line not due this month (`notDue`). */
  row?: LineRowOptions;
  /** The first month: its payment was before the start, _780 € · avant Pocket_. */
  ignored?: boolean;
}) {
  const theme = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const said: LineRowOptions = { ...row, ignored };
  const meta = lineMeta(planned, options, said);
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
  const stacked = stacksAt(fontScale);
  const cents = planned.planned + planned.carried;
  const money = <MoneyText cents={cents} kind="planned" amountStyle="body" />;
  // Counted nowhere, its reason in the pencil's words: not due this month
  // (_29,99 € · en mars_), or from before the first month's start.
  const aside = row?.notDue
    ? notDueAmountText(cents, row.notDue.dueMonth).slice(
        formatMoney(cents).length,
      )
    : ignored
      ? ` · ${FIRST_MONTH_COPY.ignored}`
      : null;
  const amount = aside ? (
    <View style={styles.notDue}>
      {money}
      <Text style={[textStyle("bodyMedium"), { color: theme.pocket.pencil }]}>
        {aside}
      </Text>
    </View>
  ) : (
    money
  );
  const label = spokenLineLabel(planned, options, said);
  const spoken = ignored
    ? `${label.replace(/\.$/, "")}, ${FIRST_MONTH_COPY.ignored}.`
    : label;

  return (
    <Pressable
      accessible
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={
        instalment
          ? `${spoken.replace(/\.$/, "")}, ${instalment.title}.`
          : spoken
      }
      disabled={!onPress}
      {...(onPress ? pressAndMenu(onPress, onLongPress) : {})}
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
            {row?.groupName ?? planned.line.name}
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
  notDue: { flexDirection: "row", alignItems: "baseline", flexShrink: 0 },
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
