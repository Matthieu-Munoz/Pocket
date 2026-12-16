// The budget's rows (pocket-components § Line row, § Upcoming row, § Avatars):
// a spending line with its progress, a due or upcoming item, and Hors plan.
// Each row is one focus stop speaking the home-shared sentence; its action
// (_Prendre sur une autre ligne_, _Valider_) is its own target and a
// TalkBack custom action. Real figures are ink, planned ones pencil; no
// colour change when over: the hatch and the amount say it. In the
// current month lead with what is left, then show actual vs planned.
import {
  type Group,
  HOME_COPY,
  lineRowMeta,
  type UnplannedView,
} from "@pocket/shared";
import { corner, motion, size, space, type } from "@pocket/tokens";
import type { ReactNode } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { ActivityAvatar } from "../activity/ActivityAvatar";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import type { HomeLineRow, HomeUpcomingRow } from "../home/home-model";
import { GroupAvatar } from "../plan/GroupAvatar";
import { Button } from "../system/Button";
import { Icon } from "../system/Icon";
import { Pressable } from "../system/Pressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { LineBar } from "./LineBar";
import { widenSeparators } from "./MoneyText";
import { OverSentence, OverTag } from "./Overspend";

/** The dashed ring's outer edge from the avatar: a 2dp gap, then its line. */
const RING_OUT = space.half + size.fieldBorder;

/** The row's ripple and press. */
function useRowPress() {
  const theme = useTheme();
  return {
    android_ripple: {
      color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
    },
  };
}

function Avatar({
  group,
  ring,
}: {
  group: Group | null;
  ring?: "dashed" | "plain";
}) {
  const theme = useTheme();
  const box = size.avatar + 2 * RING_OUT;
  return (
    <View style={styles.avatarBox}>
      {group ? (
        <GroupAvatar group={group} size="row" />
      ) : (
        <View style={styles.avatarFallback} />
      )}
      {ring === "dashed" ? (
        <Svg width={box} height={box} style={styles.ring} pointerEvents="none">
          <Circle
            cx={box / 2}
            cy={box / 2}
            r={box / 2 - 0.75}
            stroke={theme.pocket.pencilLine}
            strokeWidth={size.fieldBorder}
            strokeDasharray="4 3"
            fill="none"
          />
        </Svg>
      ) : null}
    </View>
  );
}

/**
 * A row's name and figures: side by side, the figures under the name from
 * 130 % (`stacksAt`; 10-accessibility § Text size and zoom), so the name
 * has the row's width and never breaks mid-word (_Coiffeu/r_ at 200 %).
 */
function useRowTop() {
  const { fontScale } = useWindowDimensions();
  return stacksAt(fontScale)
    ? {
        top: [styles.top, styles.topStacked],
        name: null,
        amounts: [styles.amounts, styles.amountsStacked],
      }
    : { top: styles.top, name: styles.nameColumn, amounts: styles.amounts };
}

/** A spending line (Line row, Home variants: monthly, weekly, future). */
export function LineRow({
  row,
  onPress,
  onMove,
}: {
  row: HomeLineRow;
  onPress: () => void;
  onMove: () => void;
}) {
  const theme = useTheme();
  const { view } = row;
  const meta = lineRowMeta(view);
  const press = useRowPress();
  const rowTop = useRowTop();
  const accent = row.group
    ? theme.group(row.group.color).accent
    : theme.colors.primary;
  const muted = theme.colors.onSurfaceVariant;
  const remaining = view.remaining;
  const stacked = stacksAt(useWindowDimensions().fontScale);
  const trailingStyle = amountTextStyle(
    remaining ? "small" : "body",
    view.trailing.kind === "planned" ? "planned" : "real",
  );
  const trailing =
    view.trailing.kind === "words" ? (
      <Text style={[textStyle("bodyMedium"), { color: theme.pocket.pencil }]}>
        {view.trailing.text}
      </Text>
    ) : (
      <Text
        style={[
          trailingStyle,
          {
            color:
              view.trailing.kind === "planned"
                ? theme.pocket.pencil
                : theme.pocket.ink,
          },
        ]}
      >
        {widenSeparators(view.trailing.text, trailingStyle)}
      </Text>
    );
  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={view.spoken}
      accessibilityActions={
        view.move !== null
          ? [{ name: "move", label: HOME_COPY.move }]
          : undefined
      }
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === "move") onMove();
      }}
      onPress={onPress}
      {...press}
      style={styles.row}
    >
      <Avatar group={row.group} />
      <View style={styles.text}>
        <View style={[rowTop.top, remaining && !stacked && styles.wrap]}>
          <View
            style={remaining && !stacked ? styles.currentName : rowTop.name}
          >
            <Text
              style={[
                textStyle("bodyLarge"),
                { color: theme.colors.onSurface },
              ]}
            >
              {view.name}
            </Text>
            {meta ? (
              <Text style={[textStyle("bodyMedium"), { color: muted }]}>
                {meta}
              </Text>
            ) : null}
          </View>
          <View style={[rowTop.amounts, remaining && styles.currentAmounts]}>
            {remaining ? (
              <Text
                style={[
                  textStyle("titleMedium"),
                  !stacked && styles.alignEnd,
                  {
                    color:
                      remaining.tone === "over"
                        ? theme.pocket.over
                        : theme.pocket.ink,
                  },
                ]}
              >
                {widenSeparators(remaining.text, textStyle("titleMedium"))}
              </Text>
            ) : (
              trailing
            )}
            {view.plan ? (
              <View
                style={[
                  styles.planRow,
                  remaining && styles.wrap,
                  remaining && !stacked && styles.spent,
                ]}
              >
                {remaining ? trailing : null}
                {view.overTag ? (
                  // `+20 €` before _sur 60 €_ (round 2, item 7): not spoken
                  // on its own, the row's label says it.
                  <OverTag text={view.overTag} />
                ) : null}
                <Text
                  numberOfLines={remaining ? undefined : 1}
                  style={[
                    amountTextStyle("small", "planned"),
                    remaining ? styles.currentAmounts : styles.noShrink,
                    { color: theme.pocket.pencil },
                  ]}
                >
                  {widenSeparators(
                    view.plan,
                    amountTextStyle("small", "planned"),
                  )}
                </Text>
                {view.rollover ? (
                  <Icon name="redo" size={size.iconInline} color={muted} />
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
        {view.bar ? (
          <View style={styles.bar}>
            <LineBar values={view.bar} accent={accent} />
          </View>
        ) : null}
        {view.monthLine ? (
          <Text style={[textStyle("bodySmall"), { color: muted }]}>
            <Text style={{ color: theme.pocket.ink }}>
              {widenSeparators(view.monthLine.spent, textStyle("bodySmall"))}
            </Text>
            {" sur "}
            <Text style={{ color: theme.pocket.pencil }}>
              {widenSeparators(view.monthLine.planned, textStyle("bodySmall"))}
            </Text>
            {" ce mois-ci"}
          </Text>
        ) : null}
        {view.carriedNote ? (
          <Text style={[textStyle("bodySmall"), { color: muted }]}>
            {widenSeparators(view.carriedNote, textStyle("bodySmall"))}
          </Text>
        ) : null}
        {view.sentence?.tone === "over" ? (
          <OverSentence text={view.sentence.text} />
        ) : view.sentence ? (
          <Text style={[textStyle("bodyMedium"), { color: muted }]}>
            {widenSeparators(view.sentence.text, textStyle("bodyMedium"))}
          </Text>
        ) : null}
        {view.move !== null ? (
          <View style={styles.action}>
            <Button variant="text" label={HOME_COPY.move} onPress={onMove} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** A due or upcoming item (Upcoming row). */
export function UpcomingRow({
  row,
  onPress,
  onLongPress,
  onValidate,
}: {
  row: HomeUpcomingRow;
  onPress: () => void;
  onLongPress: () => void;
  onValidate: () => void;
}) {
  const theme = useTheme();
  const { view } = row;
  const press = useRowPress();
  const rowTop = useRowTop();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  const muted = theme.colors.onSurfaceVariant;
  const meta = (
    <View style={styles.metaRow}>
      <Text style={[textStyle("bodyMedium"), { color: muted }]}>
        {view.metaStart}
      </Text>
      {view.icon ? (
        <View style={styles.metaIcon}>
          <Icon name={view.icon} size={size.iconInline} color={muted} />
        </View>
      ) : null}
      {view.metaEnd ? (
        <Text style={[textStyle("bodyMedium"), { color: muted }]}>
          {view.metaEnd}
        </Text>
      ) : null}
    </View>
  );
  const validate = view.validate ? (
    <View
      testID="upcoming-validate"
      style={stacked ? styles.validateStacked : styles.validate}
    >
      <Button
        variant="text"
        label={view.validateLabel}
        accessibilityLabel={view.validateSpoken}
        onPress={onValidate}
        style={styles.trailingButton}
      />
    </View>
  ) : null;
  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={row.spoken}
      accessibilityActions={[
        ...(view.validate
          ? [{ name: "validate", label: view.validateSpoken }]
          : []),
        { name: "longpress", label: "Plus d’actions" },
      ]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === "validate") onValidate();
        if (e.nativeEvent.actionName === "longpress") onLongPress();
      }}
      onPress={onPress}
      onLongPress={onLongPress}
      {...press}
      style={[styles.row, styles.twoLine]}
    >
      <Avatar group={row.group} ring={view.ring} />
      <View style={styles.text}>
        <View style={rowTop.top}>
          <Text
            style={[
              textStyle("bodyLarge"),
              rowTop.name,
              { color: theme.colors.onSurface },
            ]}
          >
            {view.name}
          </Text>
          <Text
            style={[
              amountTextStyle("body", "planned"),
              { color: theme.pocket.pencil },
            ]}
          >
            {widenSeparators(view.amount, amountTextStyle("body", "planned"))}
          </Text>
        </View>
        {validate && !stacked ? (
          // _Valider_ ends the meta line, under the amount (M2): the row keeps
          // the others' height.
          <View style={styles.metaAndAction}>
            <View style={styles.metaWords}>{meta}</View>
            {validate}
          </View>
        ) : (
          meta
        )}
        {row.potNote ? (
          <View style={styles.metaRow}>
            <View style={styles.metaIcon}>
              <Icon name="savings" size={size.iconInline} color={muted} />
            </View>
            <Text style={[textStyle("bodyMedium"), { color: muted }]}>
              {widenSeparators(row.potNote, textStyle("bodyMedium"))}
            </Text>
          </View>
        ) : null}
        {stacked ? validate : null}
      </View>
    </Pressable>
  );
}

/**
 * _Hors plan_: the unplanned variant (dashed avatar, ink total, no chevron),
 * the last row of _Dépenses au fil du mois_: it is spending, and it counts in the
 * hero (audit M3).
 * Activity's dashed avatar with `more_horiz`: the row totals many
 * operations, so it carries no one's emoji.
 */
export function UnplannedRow({
  view,
  onPress,
}: {
  view: UnplannedView;
  onPress: () => void;
}) {
  const theme = useTheme();
  const press = useRowPress();
  const rowTop = useRowTop();
  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={view.spoken}
      onPress={onPress}
      {...press}
      style={[styles.row, styles.twoLine]}
    >
      <View style={styles.avatarBox}>
        <ActivityAvatar avatar={{ kind: "unplanned", emoji: null }} />
      </View>
      <View style={styles.text}>
        <View style={rowTop.top}>
          <Text
            style={[
              textStyle("bodyLarge"),
              rowTop.name,
              { color: theme.colors.onSurface },
            ]}
          >
            {view.label}
          </Text>
          <Text
            style={[
              amountTextStyle("body", "real"),
              { color: theme.pocket.ink },
            ]}
          >
            {widenSeparators(view.amount, amountTextStyle("body", "real"))}
          </Text>
        </View>
        <Text
          style={[
            textStyle("bodyMedium"),
            { color: theme.colors.onSurfaceVariant },
          ]}
        >
          {view.meta}
        </Text>
      </View>
    </Pressable>
  );
}

/** A section title (`titleMedium`, a heading for TalkBack). */
export function SectionTitle({
  children,
  note,
}: {
  children: ReactNode;
  note?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.section}>
      <Text
        accessibilityRole="header"
        style={[textStyle("titleMedium"), { color: colors.onSurface }]}
      >
        {children}
      </Text>
      {note ? (
        <Text
          style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
        >
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    gap: space[4],
    minHeight: size.listTwoLine,
  },
  twoLine: { minHeight: size.listTwoLine },
  avatarBox: {
    width: size.avatar,
    height: size.avatar,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarFallback: {
    width: size.avatar,
    height: size.avatar,
    borderRadius: corner.full,
  },
  ring: { position: "absolute", top: -RING_OUT, left: -RING_OUT },
  text: { flex: 1, gap: space[1] },
  top: { flexDirection: "row", alignItems: "flex-start", gap: space[2] },
  nameColumn: { flex: 1 },
  currentName: { flexGrow: 1, flexBasis: 96 },
  currentAmounts: { maxWidth: "100%" },
  alignEnd: { textAlign: "right" },
  wrap: { flexWrap: "wrap" },
  spent: { justifyContent: "flex-end" },
  topStacked: { flexDirection: "column", gap: 0 },
  amountsStacked: { alignItems: "flex-start" },
  amounts: { alignItems: "flex-end", flexShrink: 0 },
  planRow: { flexDirection: "row", alignItems: "center", gap: space[1] },
  bar: { marginTop: space[1] },
  // The icon follows its word; _, aujourd’hui_ follows the icon.
  metaRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap" },
  metaIcon: { marginStart: space[1] },
  noShrink: { flexShrink: 0 },
  trailingButton: { alignSelf: "flex-end" },
  action: { alignItems: "flex-start", marginStart: -space[4] },
  metaAndAction: { flexDirection: "row", alignItems: "center", gap: space[2] },
  metaWords: { flex: 1 },
  // The 48dp target takes the meta line's height: it reaches over the name's
  // line and the row's padding, inside the row (a touch outside it is lost).
  validate: {
    marginEnd: -space[4],
    marginTop: -(size.touchTarget - type.bodyMedium.lineHeight) / 2,
    marginBottom: -space[3],
  },
  validateStacked: { alignItems: "flex-end", marginEnd: -space[4] },
  section: {
    paddingHorizontal: space[4],
    paddingTop: space[4],
    gap: space[1],
    paddingBottom: space[1],
  },
});
