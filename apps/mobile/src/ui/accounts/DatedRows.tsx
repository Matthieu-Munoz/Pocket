import {
  type ComptesSelection,
  type ComptesView,
  COMPTES_COPY as copy,
  type Id,
  spokenMoney,
} from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { useCallback, useState } from "react";
import {
  type AccessibilityActionEvent,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useLocalStore } from "@/data/local-store";
import { ACTIVITY_COPY } from "../activity/copy";
import { OperationMenu } from "../activity/OperationMenu";
import { ROW_MENU, SwipeAction } from "../activity/SwipeRow";
import { useDelete } from "../activity/useDelete";
import { stacksAt } from "../font-scale";
import { amountTextStyle, sheetAmountStyle, textStyle } from "../fonts";
import { MoneyInText } from "../pocket/MoneyInText";
import { widenSeparators } from "../pocket/MoneyText";
import { Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { CrossFade } from "../system/CrossFade";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { openActivityHistory, openLineEditor, openTransaction } from "./routes";

const ACTIONS = ACTIVITY_COPY.moreActions;

type Account = Extract<ComptesView["detail"], { kind: "account" }>;

export function DetailRow({
  label,
  amount,
  spoken,
  onPress,
  onDelete,
  onMore,
  planned = false,
  date,
  divider,
}: {
  label: string;
  amount?: string | undefined;
  spoken: string;
  onPress?: (() => void) | undefined;
  /** A past row, swiped away: TalkBack has it as _Supprimer_. */
  onDelete?: () => void;
  /** Held, or TalkBack's _Plus d’actions_: the operation's menu. */
  onMore?: () => void;
  planned?: boolean;
  /** A null date still occupies its column, undefined means an undated list. */
  date?: string | null;
  divider?: boolean;
}) {
  const { pocket, colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = stacksAt(fontScale);
  const number = amountTextStyle("body", planned ? "planned" : "real");
  const content = (
    <>
      {date !== undefined && (!stacked || date) ? (
        <Text
          style={[
            textStyle("bodyMedium"),
            !stacked && styles.day,
            { color: pocket.pencil },
          ]}
        >
          {date}
        </Text>
      ) : null}
      {/* The label can be an amount sentence (the savings' loose line). */}
      <MoneyInText
        style={[
          textStyle("bodyLarge"),
          !stacked && styles.name,
          { color: pocket.ink },
        ]}
      >
        {label}
      </MoneyInText>
      {amount ? (
        <CrossFade
          value={amount}
          align={stacked ? "start" : "end"}
          style={styles.amount}
        >
          <Text
            style={[number, { color: planned ? pocket.pencil : pocket.ink }]}
          >
            {widenSeparators(amount, number)}
          </Text>
        </CrossFade>
      ) : null}
    </>
  );
  // A planned row keeps its own height, pressed or not: the locked page.
  const minHeight =
    onPress && !(planned && date !== undefined)
      ? size.touchTarget
      : date === null && !divider
        ? size.datedRowSameDay
        : size.datedRow;
  const style = [
    stacked ? styles.stacked : styles.row,
    {
      minHeight,
      // FC-15: first-line alignment, the one-line row still centred.
      ...(stacked
        ? null
        : {
            paddingVertical: Math.max(
              0,
              (minHeight - textStyle("bodyLarge").lineHeight * fontScale) / 2,
            ),
          }),
    },
    // Opaque over what a swipe uncovers.
    onDelete && { backgroundColor: colors.surface },
    divider && {
      borderTopColor: colors.outlineVariant,
      borderTopWidth: StyleSheet.hairlineWidth,
    },
  ];
  return onPress ? (
    <RingPressable
      ring={{ radius: corner.small, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityActions={
        onDelete || onMore
          ? [
              ...(onMore ? [{ name: "more", label: ACTIONS }] : []),
              ...(onDelete ? [{ name: "delete", label: copy.delete }] : []),
            ]
          : undefined
      }
      onAccessibilityAction={(e: AccessibilityActionEvent) => {
        if (e.nativeEvent.actionName === "delete") onDelete?.();
        if (e.nativeEvent.actionName === "more") onMore?.();
      }}
      android_ripple={{
        color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
      }}
      onPress={onPress}
      onLongPress={onMore}
      style={style}
    >
      {content}
    </RingPressable>
  ) : (
    <View accessible accessibilityLabel={spoken} style={style}>
      {content}
    </View>
  );
}

export function DetailHeading({
  label,
  end,
}: {
  label: string;
  end?: { amount: number; text: string };
}) {
  const { pocket } = useTheme();
  const number = sheetAmountStyle("body", "planned", "semiBold");
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={
        end ? `${label}, ${spokenMoney(end.amount, { planned: true })}` : label
      }
      style={styles.heading}
    >
      <Text style={[textStyle("titleMedium"), { color: pocket.ink }]}>
        {label}
      </Text>
      {end ? (
        <CrossFade value={end.text} align="end">
          <Text style={[number, { color: pocket.pencil }]}>
            {widenSeparators(end.text, number)}
          </Text>
        </CrossFade>
      ) : null}
    </View>
  );
}

/**
 * As Activité's rows: swiped end to start it goes (AC-48); held, it opens the
 * operation's menu (AC-49, AC-63), which leads nowhere to this same `page`.
 */
function PastRow({
  row,
  page,
  divider,
}: {
  row: Account["history"]["rows"][number];
  page: Id;
  divider: boolean;
}) {
  const store = useLocalStore();
  const remove = useDelete();
  const [menu, setMenu] = useState(false);
  const close = useCallback(() => setMenu(false), []);
  return (
    <SwipeAction
      onAction={(restore) => {
        const tx = store?.state.get("transaction", row.id);
        if (tx) remove(tx, restore);
        else restore();
      }}
    >
      {(swipe) => (
        <>
          <DetailRow
            label={row.label}
            amount={row.amountLabel}
            spoken={row.spoken}
            date={row.dayLabel}
            divider={divider}
            onPress={() => openTransaction(row.id)}
            onDelete={swipe}
            onMore={() => setMenu(true)}
          />
          {menu ? (
            <OperationMenu
              id={row.id}
              hide={page}
              anchor={ROW_MENU}
              onDelete={swipe}
              onClose={close}
            />
          ) : null}
        </>
      )}
    </SwipeAction>
  );
}

export function DatedRows({
  subject,
  from = 0,
  upcoming,
  history,
  onPending,
}: {
  subject: ComptesSelection;
  /** Its first row's place on the screen, as it arrives. */
  from?: number;
  upcoming: Account["upcoming"];
  history: Account["history"];
  /** A transfer to make, pressed among the planned rows. */
  onPending?: (id: Id) => void;
}) {
  const { pocket } = useTheme();
  const opens = (row: NonNullable<Account["upcoming"]>["rows"][number]) => {
    const { opens: to } = row;
    if (to?.kind === "line") return () => openLineEditor(to.id, to.month);
    return to && onPending ? () => onPending(to.id) : undefined;
  };
  const past = from + (upcoming ? 1 + upcoming.rows.length : 0);
  return (
    <RowMotion scope={subject.id} gap={size.sectionGap}>
      {upcoming ? (
        <View key="upcoming">
          <Arrive index={from}>
            <DetailHeading
              label={upcoming.heading}
              end={{ amount: upcoming.end, text: upcoming.endLabel }}
            />
          </Arrive>
          <RowMotion scope={subject.id}>
            {upcoming.rows.map((row, i) => (
              <Arrive key={row.id} index={from + 1 + i}>
                <DetailRow
                  label={row.label}
                  amount={row.amountLabel}
                  spoken={row.spoken}
                  date={row.dayLabel}
                  planned
                  onPress={opens(row)}
                  divider={i > 0 && row.day !== upcoming.rows[i - 1]?.day}
                />
              </Arrive>
            ))}
          </RowMotion>
        </View>
      ) : null}
      <View key="history">
        <Arrive index={past}>
          <DetailHeading label={copy.history} />
        </Arrive>
        <RowMotion scope={subject.id}>
          {history.rows.length === 0 ? (
            <Arrive key="empty" index={past + 1}>
              <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
                {copy.emptyHistory}
              </Text>
            </Arrive>
          ) : null}
          {history.rows.map((row, i) => (
            <Arrive key={row.id} index={past + 1 + i}>
              <PastRow
                row={row}
                page={subject.id}
                divider={i > 0 && row.dayLabel !== null}
              />
            </Arrive>
          ))}
          {history.more ? (
            <Arrive key="more" index={past + 1 + history.rows.length}>
              <Button
                variant="text"
                flush="start"
                label={copy.seeAll}
                onPress={() => openActivityHistory(subject)}
              />
            </Arrive>
          ) : null}
        </RowMotion>
      </View>
    </RowMotion>
  );
}

const styles = StyleSheet.create({
  // FC-15: the date and the amount sit on the first line of a wrapped label.
  row: { flexDirection: "row", alignItems: "flex-start", gap: space[2] },
  stacked: { paddingVertical: space[2] },
  day: { width: size.dayColumn },
  name: { flex: 1 },
  amount: { maxWidth: "100%" },
  heading: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    flexWrap: "wrap",
    paddingBottom: space[1],
  },
});
