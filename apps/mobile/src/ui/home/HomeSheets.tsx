// _D’où vient ce chiffre_ (home.md § Interactions), the breakdown under the
// hero: each row taps through to Plan or Activity; the division lines under
// it.
import {
  type BreakdownRow,
  type BreakdownView,
  type Cents,
  HOME_COPY,
  type Id,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { Button } from "../system/Button";
import { Icon } from "../system/Icon";
import { type CloseSheet, InfoSheet } from "../system/InfoSheet";
import { Pressable } from "../system/Pressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";

// ---- the breakdown ----

export function BreakdownSheet({
  view,
  adjust = false,
  onRow,
  onContributor,
  onMove,
  onAccounts,
  onClose,
}: {
  view: BreakdownView;
  adjust?: boolean;
  onRow: (row: BreakdownRow) => void;
  onContributor?: (id: Id | "unplanned") => void;
  onMove?: (amount: Cents) => void;
  onAccounts?: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  const { contributor, move } = view;
  const afterClose = (close: CloseSheet, action: () => void) =>
    close(() => {
      onClose();
      action();
    });
  return (
    <InfoSheet
      title={view.title}
      onClose={onClose}
      footer={
        view.accounts && onAccounts
          ? (close) => (
              <Button
                variant="primary"
                fullWidth
                label={HOME_COPY.allAccounts}
                onPress={() => afterClose(close, onAccounts)}
              />
            )
          : undefined
      }
    >
      {(close) => (
        <>
          {view.rows.map((row, index) => (
            <BreakdownItem
              key={rowKey(row, index)}
              row={row}
              stacked={stacked}
              initial={adjust && row.key === "remaining"}
              onSelect={(selected) => afterClose(close, () => onRow(selected))}
            />
          ))}
          {[view.perDay, view.week, view.note].map((note) =>
            note ? (
              <Text
                key={note}
                style={[
                  textStyle("bodyMedium"),
                  styles.note,
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {widenSeparators(note, textStyle("bodyMedium"))}
              </Text>
            ) : null,
          )}
          {contributor && onContributor ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={contributor.spoken}
              onPress={() =>
                afterClose(close, () => onContributor(contributor.target))
              }
              style={styles.row}
            >
              <Text
                style={[
                  textStyle("bodyLarge"),
                  styles.shrink,
                  { color: colors.primary },
                ]}
              >
                {widenSeparators(contributor.text, textStyle("bodyLarge"))}
              </Text>
            </Pressable>
          ) : null}
          {move && onMove ? (
            <Button
              variant="text"
              label={HOME_COPY.move}
              onPress={() => afterClose(close, () => onMove(move))}
            />
          ) : null}
        </>
      )}
    </InfoSheet>
  );
}

function rowKey(row: BreakdownRow, index: number) {
  return `${row.key}:${index}:${row.lineId ?? row.accountId ?? ""}`;
}

function BreakdownItem({
  row,
  stacked,
  initial = false,
  nested = false,
  onSelect,
}: {
  row: BreakdownRow;
  stacked: boolean;
  initial?: boolean;
  nested?: boolean;
  onSelect: (row: BreakdownRow) => void;
}) {
  const { colors, pocket } = useTheme();
  const [expanded, setExpanded] = useState(initial);
  const group = Boolean(row.children?.length);
  const link = row.target && (row.target !== "close" || row.month);
  const total = row.key === "left";
  const amount = amountTextStyle(total ? "title" : "body", "real");
  const style = [
    styles.row,
    stacked && styles.stacked,
    total && styles.total,
    (nested || row.detail) && styles.detail,
  ];
  const content = (
    <>
      <Text
        style={[
          textStyle(total || row.subtotal ? "titleMedium" : "bodyLarge"),
          !stacked && styles.rowLabel,
          { color: link ? colors.primary : colors.onSurface },
        ]}
      >
        {row.label}
      </Text>
      <View style={styles.rowAmount}>
        <Text style={[amount, styles.shrink, { color: pocket.ink }]}>
          {widenSeparators(row.text, amount)}
        </Text>
        {group || link ? (
          <Icon
            name={
              group
                ? expanded
                  ? "expand_less"
                  : "expand_more"
                : "chevron_right"
            }
            size={size.iconInline}
            color={colors.onSurfaceVariant}
          />
        ) : null}
      </View>
    </>
  );
  if (!group && !link)
    return (
      <View accessible accessibilityLabel={row.spoken} style={style}>
        {content}
      </View>
    );
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={row.spoken}
        accessibilityState={group ? { expanded } : undefined}
        accessibilityHint={
          row.target === "override"
            ? "Changer pour ce mois seulement"
            : undefined
        }
        onPress={() => (group ? setExpanded((value) => !value) : onSelect(row))}
        android_ripple={{ color: withOpacity(colors.onSurface, 0.1) }}
        style={style}
      >
        {content}
      </Pressable>
      {expanded
        ? row.children?.map((child, index) => (
            <BreakdownItem
              key={rowKey(child, index)}
              nested
              row={child}
              stacked={stacked}
              onSelect={onSelect}
            />
          ))
        : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    paddingHorizontal: space[6],
    paddingVertical: space[2],
    gap: space[4],
  },
  stacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    gap: space.half,
  },
  total: { marginTop: space[2] },
  detail: { paddingStart: space[10], minHeight: size.touchTarget },
  rowAmount: {
    flexDirection: "row",
    alignItems: "center",
    maxWidth: "100%",
    gap: space[1],
  },
  shrink: { flexShrink: 1 },
  // Wraps beside its figure (_Dépenses à date fixe et épargne_ at 360 dp).
  // A bare `flex: 1` keeps a long label on one line inside a sheet and pushes
  // the figure off the screen.
  rowLabel: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  note: { paddingHorizontal: space[6], paddingTop: space[2] },
});
