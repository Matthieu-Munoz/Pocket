// Home's rows (pocket-components § Line row, § Upcoming row, § Avatars):
// a spending line with its progress, a due or upcoming item, and Hors plan.
// Each row is one focus stop speaking the home-shared sentence; its action
// (_Prendre sur une autre ligne_, _Valider_) is its own target and a
// TalkBack custom action. Real figures are ink, planned ones pencil; no
// colour change when over: the hatch, the plan mark, the `+20 €` tag and
// the sentence say it (round 2, item 7).
import {
  type Group,
  HOME_COPY,
  OVER_TAG_PADDING_Y,
  type UnplannedView,
} from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { amountTextStyle, textStyle } from "../fonts";
import { GroupAvatar } from "../plan/GroupAvatar";
import { Button } from "../system/Button";
import { Icon } from "../system/Icon";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import type { HomeLineRow, HomeUpcomingRow } from "./home-model";
import { LineBar } from "./LineBar";
import { OverSentence } from "./Overspend";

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
  const box = size.avatar + 2 * (2 + 1.5);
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
            strokeWidth={1.5}
            strokeDasharray="4 3"
            fill="none"
          />
        </Svg>
      ) : null}
    </View>
  );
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
  const press = useRowPress();
  const accent = row.group
    ? theme.group(row.group.color).accent
    : theme.colors.primary;
  const muted = theme.colors.onSurfaceVariant;
  const trailing =
    view.trailing.kind === "words" ? (
      <Text style={[textStyle("bodyMedium"), { color: theme.pocket.pencil }]}>
        {view.trailing.text}
      </Text>
    ) : (
      <Text
        style={[
          amountTextStyle(
            "body",
            view.trailing.kind === "planned" ? "planned" : "real",
          ),
          {
            color:
              view.trailing.kind === "planned"
                ? theme.pocket.pencil
                : theme.pocket.ink,
          },
        ]}
      >
        {view.trailing.text}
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
        <View style={styles.top}>
          <View style={styles.nameColumn}>
            <Text
              style={[
                textStyle("bodyLarge"),
                { color: theme.colors.onSurface },
              ]}
            >
              {view.name}
            </Text>
            {view.weekLabel ? (
              <Text style={[textStyle("bodyMedium"), { color: muted }]}>
                {view.weekLabel}
              </Text>
            ) : null}
          </View>
          <View style={styles.amounts}>
            {trailing}
            {view.plan ? (
              <View style={styles.planRow}>
                {view.overTag ? (
                  // `+20 €` before _sur 60 €_ (round 2, item 7): not spoken
                  // on its own, the row's label says it.
                  <View
                    style={[
                      styles.overTag,
                      { backgroundColor: theme.colors.surfaceContainerHigh },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        amountTextStyle("small", "real"),
                        styles.semiBoldAmount,
                        { color: theme.pocket.over },
                      ]}
                    >
                      {view.overTag}
                    </Text>
                  </View>
                ) : null}
                <Text
                  numberOfLines={1}
                  style={[
                    amountTextStyle("small", "planned"),
                    styles.noShrink,
                    { color: theme.pocket.pencil },
                  ]}
                >
                  {view.plan}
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
              {view.monthLine.spent}
            </Text>
            {" sur "}
            <Text style={{ color: theme.pocket.pencil }}>
              {view.monthLine.planned}
            </Text>
            {" ce mois-ci"}
          </Text>
        ) : null}
        {view.carriedNote ? (
          <Text style={[textStyle("bodySmall"), { color: muted }]}>
            {view.carriedNote}
          </Text>
        ) : null}
        {view.sentence?.tone === "over" ? (
          <OverSentence text={view.sentence.text} />
        ) : view.sentence ? (
          <Text style={[textStyle("bodyMedium"), { color: muted }]}>
            {view.sentence.text}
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
  const muted = theme.colors.onSurfaceVariant;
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
      style={[styles.row, view.validate ? styles.tall : styles.twoLine]}
    >
      <Avatar group={row.group} ring={view.ring} />
      <View style={styles.text}>
        <View style={styles.top}>
          <Text
            style={[
              textStyle("bodyLarge"),
              styles.nameColumn,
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
            {view.amount}
          </Text>
        </View>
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
        {row.potNote ? (
          <View style={styles.metaRow}>
            <View style={styles.metaIcon}>
              <Icon name="savings" size={size.iconInline} color={muted} />
            </View>
            <Text style={[textStyle("bodyMedium"), { color: muted }]}>
              {row.potNote}
            </Text>
          </View>
        ) : null}
        {view.validate ? (
          <View style={styles.validate}>
            <Button
              variant="text"
              label={view.validateLabel}
              accessibilityLabel={view.validateSpoken}
              onPress={onValidate}
              style={styles.trailingButton}
            />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** _Hors plan_: the unplanned variant (dashed avatar, ink total, no chevron). */
export function UnplannedRow({
  view,
  onPress,
}: {
  view: UnplannedView;
  onPress: () => void;
}) {
  const theme = useTheme();
  const press = useRowPress();
  const box = size.avatar;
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
        <View
          style={[
            styles.unplanned,
            { backgroundColor: theme.pocket.unplannedContainer },
          ]}
        >
          <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
            <Circle
              cx={box / 2}
              cy={box / 2}
              r={box / 2 - 0.75}
              stroke={theme.pocket.pencilLine}
              strokeWidth={1.5}
              strokeDasharray="4 3"
              fill="none"
            />
          </Svg>
          <Icon name="more_horiz" color={theme.colors.onSurfaceVariant} />
        </View>
      </View>
      <View style={styles.text}>
        <View style={styles.top}>
          <Text
            style={[
              textStyle("bodyLarge"),
              styles.nameColumn,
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
            {view.amount}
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
export function SectionTitle({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={[
        textStyle("titleMedium"),
        styles.section,
        { color: colors.onSurface },
      ]}
    >
      {children}
    </Text>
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
  tall: { minHeight: size.listThreeLine },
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
  ring: { position: "absolute", top: -3.5, left: -3.5 },
  unplanned: {
    width: size.avatar,
    height: size.avatar,
    borderRadius: corner.full,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, gap: space[1] },
  top: { flexDirection: "row", alignItems: "flex-start", gap: space[2] },
  nameColumn: { flex: 1 },
  amounts: { alignItems: "flex-end", flexShrink: 0 },
  planRow: { flexDirection: "row", alignItems: "center", gap: space[1] },
  bar: { marginTop: space[1] },
  // The icon follows its word; _, aujourd’hui_ follows the icon.
  metaRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap" },
  metaIcon: { marginStart: space[1] },
  noShrink: { flexShrink: 0 },
  // The overspend tag (round 2, item 7): `corner.small`, 1dp × 6dp.
  overTag: {
    borderRadius: corner.small,
    paddingVertical: OVER_TAG_PADDING_Y,
    paddingHorizontal: space["1half"],
    flexShrink: 0,
  },
  // `amount.small` at weight 600: the static instance.
  semiBoldAmount: { fontFamily: "PocketNum-SemiBold" },
  trailingButton: { alignSelf: "flex-end" },
  action: { alignItems: "flex-start", marginStart: -space[4] },
  validate: { alignItems: "flex-end", marginEnd: -space[4] },
  section: {
    paddingHorizontal: space[4],
    paddingTop: space[6],
    paddingBottom: space[2],
  },
});
