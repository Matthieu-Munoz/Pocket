// The check-in page's parts on Android (weekly-check-in.md § Android layout):
// the bar's two-line title, the week's total, the month in one line, a hors
// plan row with its chips (or, once a chip is tapped, _Rangée dans Courses_
// with _Annuler_ inline), the balance step and the loading blocks. Pocket
// controls only (Chip, Button, AmountField); the rows are Home's and
// Activity's own.
import {
  CHECKIN_COPY as C,
  type Cents,
  checkInAssigned,
  correctPreview,
  formatMoney,
  type Group,
  type Line,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { TransactionRow } from "../activity/TransactionRow";
import { textStyle } from "../fonts";
import { GroupAvatar } from "../plan/GroupAvatar";
import { MoneyText } from "../pocket/MoneyText";
import { AmountField } from "../system/AmountField";
import { Button } from "../system/Button";
import { Chip } from "../system/Chip";
import { useTheme } from "../theme";
import type { BalanceStep, UnplannedRowView } from "./checkin-model";

/** _Le point de la semaine_ over _Semaine du 7 déc._ (and _Fait dimanche à 19:05_ once done). */
export function CheckInBarTitle({
  title,
  subtitle,
  doneText,
}: {
  title: string;
  subtitle: string;
  doneText: string | null;
}) {
  const { colors } = useTheme();
  const muted = colors.onSurfaceVariant;
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={[title, subtitle, doneText]
        .filter((t) => t !== null)
        .join(", ")}
      style={styles.barTitle}
      testID="checkin-bar-title"
    >
      {/* Wraps rather than cut at 200 % (_Le point de la semai…_). */}
      <Text style={[textStyle("titleLarge"), { color: colors.onSurface }]}>
        {title}
      </Text>
      <Text style={[textStyle("labelMedium"), { color: muted }]}>
        {subtitle}
      </Text>
      {doneText ? (
        <Text
          style={[textStyle("labelMedium"), { color: muted }]}
          testID="checkin-done"
        >
          {doneText}
        </Text>
      ) : null}
    </View>
  );
}

/** _189,00 €_ (`amount.title`, ink) over _dépensés du lundi 7 au dimanche 13 décembre_; one stop. */
export function WeekTotal({
  spent,
  range,
  spoken,
}: {
  spent: Cents;
  range: string;
  spoken: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={spoken}
      style={styles.total}
      testID="checkin-total"
    >
      <MoneyText cents={spent} kind="real" amountStyle="title" />
      <Text
        style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
      >
        {range}
      </Text>
    </View>
  );
}

/** _Reste à dépenser en décembre 765,75 €_ / _33,29 € par jour jusqu’au 4 janvier_. */
export function MonthLine({
  title,
  leftToSpend,
  perDay,
}: {
  title: string;
  leftToSpend: Cents;
  perDay: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${title}, ${formatMoney(leftToSpend, { centsMode: "always" })}. ${perDay}.`}
      style={styles.monthLine}
      testID="checkin-month"
    >
      <View style={styles.monthTop}>
        <Text
          style={[
            textStyle("bodyMedium"),
            styles.grow,
            { color: colors.onSurface },
          ]}
        >
          {title}
        </Text>
        <MoneyText cents={leftToSpend} kind="real" amountStyle="body" />
      </View>
      <Text
        style={[textStyle("bodySmall"), { color: colors.onSurfaceVariant }]}
      >
        {perDay}
      </Text>
    </View>
  );
}

/** A plain line of text under a section (a note, an empty section). */
export function Note({
  children,
  tone = "muted",
  inset = true,
  testID,
}: {
  children: ReactNode;
  tone?: "muted" | "pencil";
  /** The page's side margins; off inside a block that has them. */
  inset?: boolean;
  testID?: string;
}) {
  const theme = useTheme();
  return (
    <Text
      style={[
        textStyle(tone === "pencil" ? "bodySmall" : "bodyMedium"),
        inset ? styles.note : styles.noteBare,
        {
          color:
            tone === "pencil"
              ? theme.pocket.pencil
              : theme.colors.onSurfaceVariant,
        },
      ]}
      testID={testID}
    >
      {children}
    </Text>
  );
}

/** A line chip: its group's avatar, `check` once chosen. */
function LineChip({
  line,
  group,
  onPress,
}: {
  line: Line;
  group: Group | null;
  onPress: () => void;
}) {
  return (
    <Chip
      label={line.name}
      avatar={
        group
          ? (on) => (
              <GroupAvatar
                group={
                  {
                    icon: on ? "check" : group.icon,
                    color: group.color,
                  } as never
                }
                size="chip"
              />
            )
          : undefined
      }
      onPress={onPress}
      testID="checkin-chip"
    />
  );
}

/**
 * A hors plan expense of the week: the Transaction row, then its chips (two
 * lines, _Autre…_); once a chip is tapped, _Rangée dans Courses_ with
 * _Annuler_ in their place until the row collapses.
 */
export function UnplannedItem({
  row,
  groups,
  assigned,
  onOpen,
  onAssign,
  onOther,
  onUndo,
}: {
  row: UnplannedRowView;
  groups: Group[];
  /** The line given from here, while its undo lasts. */
  assigned: { lineName: string; canUndo: boolean } | null;
  onOpen: () => void;
  onAssign: (line: Line) => void;
  onOther: () => void;
  onUndo: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View testID="checkin-unplanned">
      {/* The meta wraps: _Samedi 12 décembre, Espèces_ whole at 200 %. */}
      <TransactionRow
        text={{ ...row.text, spoken: row.spoken }}
        onPress={onOpen}
        wrap
      />
      {assigned ? (
        <View style={styles.assigned} testID="checkin-assigned">
          <Text
            style={[
              textStyle("bodyMedium"),
              styles.grow,
              { color: colors.onSurface },
            ]}
          >
            {checkInAssigned(assigned.lineName).text}
          </Text>
          <Button
            variant="text"
            label={C.undo}
            disabled={!assigned.canUndo}
            onPress={onUndo}
            testID="checkin-undo"
          />
        </View>
      ) : (
        <View style={styles.chips}>
          {row.chips.map((line) => (
            <LineChip
              key={line.id}
              line={line}
              group={groups.find((g) => g.id === line.groupId) ?? null}
              onPress={() => onAssign(line)}
            />
          ))}
          <Chip label={C.other} onPress={onOther} testID="checkin-other" />
        </View>
      )}
    </View>
  );
}

/**
 * _Solde du compte courant_: Pocket's balance, the bank's in an amount
 * field with its live _Ajustement de −12,40 €_ and _Corriger_, and _C’est
 * le même solde_. Online only on Android: offline the field and buttons are
 * disabled with _Disponible en ligne_. Once checked: _Solde vérifié_.
 */
export function BalanceSection({
  step,
  typed,
  online,
  saving,
  checked,
  onTyped,
  onCorrect,
  onSame,
}: {
  step: BalanceStep;
  typed: Cents | null;
  online: boolean;
  saving: "correct" | "same" | null;
  checked: boolean;
  onTyped: (cents: Cents | null) => void;
  onCorrect: () => void;
  onSame: () => void;
}) {
  const { colors } = useTheme();
  if (checked)
    return <Note testID="checkin-balance-checked">{C.balanceChecked}</Note>;
  const preview = typed === null ? null : correctPreview(step.balance, typed);
  const busy = saving !== null;
  return (
    <View style={styles.balance} testID="checkin-balance">
      <View
        accessible
        accessibilityLabel={`${C.balanceInPocket}, ${formatMoney(step.balance, { centsMode: "always" })}`}
        style={styles.monthTop}
      >
        <Text
          style={[
            textStyle("bodyLarge"),
            styles.grow,
            { color: colors.onSurface },
          ]}
        >
          {C.balanceInPocket}
        </Text>
        <MoneyText cents={step.balance} kind="real" />
      </View>
      <AmountField
        label={C.bankBalance}
        value={typed}
        allowZero
        allowNegative
        disabled={!online || busy}
        supportingText={preview?.adjustment ?? null}
        onChange={(cents) => onTyped(cents)}
        testID="checkin-bank-balance"
      />
      <View style={styles.balanceActions}>
        <Button
          variant="text"
          label={C.sameBalance}
          disabled={!online || (busy && saving !== "same")}
          loading={saving === "same"}
          onPress={onSame}
          testID="checkin-same"
        />
        <Button
          variant="tonal"
          label={C.correct}
          disabled={
            !online ||
            preview === null ||
            preview.gap === 0 ||
            (busy && saving !== "correct")
          }
          loading={saving === "correct"}
          onPress={onCorrect}
          testID="checkin-correct"
        />
      </View>
      {online ? null : (
        <Note inset={false} testID="checkin-online-only">
          {C.onlineOnly}
        </Note>
      )}
    </View>
  );
}

/** Loading: a block per section (weekly-check-in.md § States). */
export function CheckInSkeleton() {
  const { colors } = useTheme();
  const block = (height: number, key: string) => (
    <View
      key={key}
      style={[
        styles.block,
        { height, backgroundColor: colors.surfaceContainerHigh },
      ]}
    />
  );
  return (
    <View
      style={styles.skeleton}
      importantForAccessibility="no-hide-descendants"
      testID="checkin-skeleton"
    >
      {block(size.listThreeLine * 2, "week")}
      {block(size.listThreeLine, "unplanned")}
      {block(size.listTwoLine, "next")}
      {block(size.listThreeLine, "balance")}
    </View>
  );
}

const styles = StyleSheet.create({
  barTitle: { flex: 1, justifyContent: "center" },
  grow: { flex: 1 },
  total: { paddingHorizontal: space[4], gap: space[1] },
  monthLine: {
    paddingHorizontal: space[4],
    paddingTop: space[2],
    gap: space[1],
  },
  monthTop: { flexDirection: "row", alignItems: "center", gap: space[2] },
  note: { paddingHorizontal: space[4], paddingVertical: space[1] },
  noteBare: { paddingVertical: space[1] },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space[2],
    paddingStart: space[4] + size.avatar + space[4],
    paddingEnd: space[4],
    paddingBottom: space[2],
  },
  assigned: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    paddingStart: space[4] + size.avatar + space[4],
    paddingEnd: space[2],
    minHeight: size.touchTarget,
  },
  balance: { paddingHorizontal: space[4], gap: space[3] },
  balanceActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    marginStart: -space[3],
  },
  skeleton: { padding: space[4], gap: space[4] },
  block: { borderRadius: corner.large },
});
