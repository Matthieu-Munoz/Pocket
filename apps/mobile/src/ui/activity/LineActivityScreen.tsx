// Activity filtered by one line for a month (activity.md § Filtered by a
// line), pushed from Home's line rows: the line's header (its progress, a
// weekly line's week then month, the schedule in pencil, _Modifier la
// ligne_; _Prendre sur une autre ligne_ in the overflow when over), then
// the month's rows on that line by day. `unplanned` lists _Hors plan_.
// _Changer pour ce mois seulement_ opens the month override sheet with the
// month fixed (`lineMenu`).
import {
  budgetMonthOf,
  type Cents,
  HOME_COPY,
  type Id,
  type IsoDate,
  type MonthKey,
  monthSwitcherText,
  movedMessage,
  type Transaction,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router } from "expo-router";
import { type ReactElement, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { api } from "@/data/api";
import { type LocalData, useLocalData } from "@/data/local";
import { monthInputFor } from "@/data/month-input";
import { moveMoneyOnline, undoMove } from "@/data/mutations";
import { refresh } from "@/data/sync";
import { deviceToday } from "@/data/today";
import { amountTextStyle, textStyle } from "../fonts";
import { MoveSheet } from "../home/HomeSheets";
import { homeContext } from "../home/home-model";
import { LineBar } from "../home/LineBar";
import { PLAN_COPY } from "../plan/copy";
import { GroupAvatar } from "../plan/GroupAvatar";
import { OverflowMenu } from "../plan/OverflowMenu";
import { OverrideSheet } from "../plan/OverrideSheet";
import { monthBounds, rulesOrDefault } from "../plan/plan-data";
import { useOnline } from "../plan/useOnline";
import { EmptyState } from "../pocket/EmptyState";
import { useSessionSet } from "../session-store";
import { settle } from "../settle";
import { Button } from "../system/Button";
import { IconButton } from "../system/IconButton";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { ActivitySkeleton } from "./ActivitySkeleton";
import { ACTIVITY_COPY as C } from "./copy";
import { groupByDay } from "./days";
import { searchContext } from "./filters";
import {
  type HeaderProgress,
  lineHeaderModel,
  unplannedTransactions,
} from "./line-header-model";
import { lineMenu } from "./line-menu";
import { pushDays } from "./list-items";
import { isOlderMonth, monthRows } from "./month-rows";
import { openAdd } from "./routes";
import { useDelete } from "./useDelete";
import { hiddenFetched, useOlderMonth } from "./useOlderMonth";

export function LineActivityScreen({
  lineId,
  month,
}: {
  lineId: Id | "unplanned";
  month: MonthKey | null;
}) {
  const { data } = useLocalData();
  const today = deviceToday();
  if (!data) {
    return (
      <Screen title="" onBack={() => router.back()}>
        <ActivitySkeleton />
      </Screen>
    );
  }
  return (
    <LineActivity data={data} lineId={lineId} month={month} today={today} />
  );
}

function LineActivity({
  data,
  lineId,
  month: asked,
  today,
}: {
  data: LocalData;
  lineId: Id | "unplanned";
  month: MonthKey | null;
  today: IsoDate;
}) {
  const theme = useTheme();
  const snackbar = useSnackbar();
  const online = useOnline();
  const rules = useMemo(
    () => rulesOrDefault(data.rules, today),
    [data.rules, today],
  );
  const bounds = useMemo(
    () => monthBounds(data.rules, today),
    [data.rules, today],
  );
  const month = asked ?? budgetMonthOf(today, rules);
  const ctx = useMemo(
    () => searchContext({ ...data, rules }, today),
    [data, rules, today],
  );
  const fetched = isOlderMonth(month, bounds.current, data.months);
  const older = useOlderMonth(month, fetched, data.delivery);
  const hidden = useSessionSet(hiddenFetched);
  const remove = useDelete();
  const input = useMemo(
    () => monthInputFor(data, month, today),
    [data, month, today],
  );
  const header =
    lineId !== "unplanned" && input
      ? lineHeaderModel(input, lineId, today)
      : null;
  const line =
    lineId === "unplanned" ? null : data.lines.find((l) => l.id === lineId);
  const group = line ? data.groups.find((g) => g.id === line.groupId) : null;
  const rows = useMemo(() => {
    const all = monthRows({
      month,
      current: bounds.current,
      rules,
      cachedMonths: data.months,
      transactions: data.transactions,
      older: older.state,
      hidden,
    });
    if (all === null) return null;
    return lineId === "unplanned"
      ? unplannedTransactions(all, data.lines)
      : all.filter((t: Transaction) => t.lineId === lineId);
  }, [month, bounds, rules, data, older.state, hidden, lineId]);
  const days = useMemo(() => groupByDay(rows ?? [], today), [rows, today]);
  const [menu, setMenu] = useState(false);
  const [moving, setMoving] = useState(false);
  const [overriding, setOverriding] = useState(false);
  const closed = data.closes.some(
    (c) => c.month === month && c.reopenedAt === null,
  );

  const title =
    lineId === "unplanned" ? HOME_COPY.sections.unplanned : (line?.name ?? "");
  const monthTitle = monthSwitcherText(month, today, rules, {
    menu: false,
  }).title;
  const edit = () =>
    line &&
    router.push({ pathname: "/plan/line/[id]", params: { id: line.id } });
  // Plan writes go online (the editor's rule): offline, say so.
  const whenOnline = (go: () => void) => () => {
    if (!online) snackbar.show({ message: HOME_COPY.onlineOnly });
    else go();
  };

  const items: ReactElement[] = [];
  if (header) {
    items.push(
      <View key="header" style={styles.header}>
        <View style={styles.headerTop}>
          {group ? <GroupAvatar group={group} size="row" /> : null}
          <Text
            style={[
              textStyle("bodyMedium"),
              styles.flex,
              { color: theme.pocket.pencil },
            ]}
          >
            {header.schedule}
          </Text>
        </View>
        {header.week ? (
          <Progress
            p={header.week}
            accent={
              group ? theme.group(group.color).accent : theme.colors.primary
            }
          />
        ) : null}
        <Progress
          p={header.month}
          accent={
            group ? theme.group(group.color).accent : theme.colors.primary
          }
        />
        <View style={styles.editRow}>
          <Button variant="text" label={HOME_COPY.editLine} onPress={edit} />
          <Button variant="text" label={C.add} onPress={openAdd} />
        </View>
      </View>,
    );
  }
  const sticky: number[] = [];
  if (rows === null) {
    items.push(<ActivitySkeleton key="older" />);
  } else if (days.length === 0) {
    items.push(
      <EmptyState key="empty" variant="section" title={C.noResultsFilters} />,
    );
  } else {
    pushDays(items, sticky, days, {
      ctx,
      delivery: data.delivery,
      onDelete: remove,
    });
  }

  const move = async (from: Id, amount: number) => {
    if (!line) return;
    const answer = await moveMoneyOnline({
      month,
      fromLineId: from,
      toLineId: line.id,
      amount,
    });
    const fromName = data.lines.find((l) => l.id === from)?.name ?? "";
    snackbar.show({
      message: movedMessage(amount, fromName, line.name),
      action: {
        label: HOME_COPY.undo,
        onPress: () => settle(undoMove(answer.previous)),
      },
    });
  };

  return (
    <GestureHandlerRootView style={styles.flex}>
      <Screen
        titleContent={
          <View accessible accessibilityRole="header">
            <Text
              numberOfLines={1}
              style={[
                textStyle("titleLarge"),
                { color: theme.colors.onSurface },
              ]}
            >
              {title}
            </Text>
            <Text
              style={[
                textStyle("bodySmall"),
                { color: theme.colors.onSurfaceVariant },
              ]}
            >
              {monthTitle}
            </Text>
          </View>
        }
        onBack={() => router.back()}
        actions={
          line ? (
            <IconButton
              icon="more_vert"
              label={PLAN_COPY.moreOptions}
              onPress={() => setMenu(true)}
            />
          ) : null
        }
      >
        <ScreenScrollView
          stickyHeaderIndices={sticky}
          contentContainerStyle={styles.list}
        >
          {items}
        </ScreenScrollView>
      </Screen>
      <OverflowMenu
        open={menu}
        onClose={() => setMenu(false)}
        anchor={styles.menuAnchor}
        groups={[
          lineMenu({ month, closed, canMove: Boolean(header?.move) }).map(
            ({ label, action }) => ({
              label,
              onPress:
                action.kind === "edit"
                  ? () => edit()
                  : action.kind === "overrideMonth"
                    ? whenOnline(() => setOverriding(true))
                    : whenOnline(() => setMoving(true)),
            }),
          ),
        ]}
      />
      {overriding && line ? (
        <OverrideSheet
          line={line}
          month={month}
          current={bounds.current}
          fixed
          onClose={() => setOverriding(false)}
          onSave={async (m: MonthKey, amount: Cents) => {
            await api.lineOverridesPut({
              params: { id: line.id, month: m },
              body: { amount },
            });
            await refresh().catch(() => {});
          }}
        />
      ) : null}
      {moving && input && header?.move && line ? (
        <MoveSheet
          input={input}
          ctx={homeContext(data, today)}
          target={{ lineId: line.id, amount: header.move }}
          onClose={() => setMoving(false)}
          onMove={move}
          onUncertain={(message) => {
            refresh().catch(() => {});
            snackbar.show({ message });
          }}
        />
      ) : null}
    </GestureHandlerRootView>
  );
}

function Progress({ p, accent }: { p: HeaderProgress; accent: string }) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${p.label} : ${p.text}`}
      style={styles.progress}
    >
      <View style={styles.headerTop}>
        <Text
          style={[
            textStyle("labelLarge"),
            styles.flex,
            { color: theme.colors.onSurfaceVariant },
          ]}
        >
          {p.label}
        </Text>
        <Text style={amountTextStyle("body", "real")}>
          <Text style={{ color: theme.pocket.ink }}>{p.spent}</Text>
          <Text style={{ color: theme.colors.onSurfaceVariant }}>
            {" sur "}
          </Text>
          <Text style={{ color: theme.pocket.pencil }}>{p.planned}</Text>
        </Text>
      </View>
      <LineBar values={p.bar} accent={accent} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { paddingBottom: space[20] },
  header: {
    paddingHorizontal: space[4],
    paddingTop: space[2],
    paddingBottom: space[4],
    gap: space[3],
  },
  headerTop: { flexDirection: "row", alignItems: "center", gap: space[3] },
  progress: { gap: space[2] },
  editRow: { flexDirection: "row", marginStart: -space[3], gap: space[2] },
  menuAnchor: { top: 0, right: space[2], width: 48 },
});
