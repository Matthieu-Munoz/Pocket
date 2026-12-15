// Activity filtered by one line for a month (activity.md § Filtered by a
// line), pushed from Home's line rows: the line's header (its progress, a
// weekly line's week then month, the schedule in pencil, _Modifier la
// ligne_; _Prendre sur une autre ligne_ in the overflow when over), then
// the month's rows on that line by day. `unplanned` lists _Hors plan_.
// _Changer pour ce mois seulement_ opens the month override sheet with the
// month fixed (`lineMenu`).
import {
  HOME_COPY,
  type Id,
  type IsoDate,
  type LocalState,
  lineRules,
  type MonthKey,
  monthSwitcherText,
  movedMessage,
  plannedIn,
  type Transaction,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router } from "expo-router";
import { type ReactElement, useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { refreshLocal } from "@/data/local-store";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { amountTextStyle, textStyle } from "../fonts";
import { MoveSheet, type SheetMove } from "../home/HomeSheets";
import { homeContext } from "../home/home-model";
import { LineBar } from "../home/LineBar";
import { OverSentence } from "../home/Overspend";
import { useStoreData, useTodayBundle } from "../home/store-data";
import { writes } from "../home/writes";
import { PLAN_COPY } from "../plan/copy";
import { GroupAvatar } from "../plan/GroupAvatar";
import { OverflowMenu } from "../plan/OverflowMenu";
import { OverrideSheet } from "../plan/OverrideSheet";
import { monthBounds, rulesOrDefault } from "../plan/plan-data";
import { EmptyState } from "../pocket/EmptyState";
import { widenSeparators } from "../pocket/MoneyText";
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
import { type LineSheet, lineActivityActions } from "./line-actions";
import { lineActivityInput } from "./line-activity-input";
import {
  type HeaderProgress,
  lineHeaderModel,
  lineHeaderMonth,
  unplannedTransactions,
} from "./line-header-model";
import { lineMenu } from "./line-menu";
import { pushDays } from "./list-items";
import { monthRows } from "./month-rows";
import { openAdd } from "./routes";
import { useDelete } from "./useDelete";
import { NO_OLDER } from "./useOlderMonth";

/** No fetched row is hidden: every month is in the store. */
const NO_HIDDEN: ReadonlySet<Id> = new Set();

export function LineActivityScreen({
  lineId,
  month,
}: {
  lineId: Id | "unplanned";
  month: MonthKey | null;
}) {
  const { data } = useStoreData();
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
  const rules = useMemo(
    () => rulesOrDefault(data.rules, today),
    [data.rules, today],
  );
  const bounds = useMemo(
    () => monthBounds(data.rules, today),
    [data.rules, today],
  );
  const line =
    lineId === "unplanned" ? null : data.lines.find((l) => l.id === lineId);
  // The line's calendar: its account may start its months on its own day.
  const calendar = useMemo(
    () => ({ rules, accounts: data.accounts }),
    [rules, data.accounts],
  );
  const month = asked ?? lineHeaderMonth(line ?? null, today, calendar);
  const ctx = useMemo(
    () => searchContext({ ...data, rules }, today),
    [data, rules, today],
  );
  const remove = useDelete();
  // The month's engine input from the store, any month (the header, the move).
  // Its reads in one read scope (F2-8).
  const buildInput = useCallback(
    (state: LocalState) => lineActivityInput(state, month),
    [month],
  );
  const input = useTodayBundle(buildInput);
  const header =
    lineId !== "unplanned" && input
      ? lineHeaderModel(input, lineId, today)
      : null;
  const group = line ? data.groups.find((g) => g.id === line.groupId) : null;
  const rows = useMemo(() => {
    const all = monthRows({
      month,
      current: bounds.current,
      calendar: ctx.counted,
      cachedMonths: data.months,
      transactions: data.transactions,
      older: NO_OLDER,
      hidden: NO_HIDDEN,
    });
    if (all === null) return null;
    return lineId === "unplanned"
      ? unplannedTransactions(all, data.lines)
      : all.filter((t: Transaction) => t.lineId === lineId);
  }, [month, bounds, ctx, data, lineId]);
  const days = useMemo(() => groupByDay(rows ?? [], today), [rows, today]);
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState<LineSheet | null>(null);
  const closed = data.closes.some(
    (c) => c.month === month && c.reopenedAt === null,
  );

  const title =
    lineId === "unplanned" ? HOME_COPY.sections.unplanned : (line?.name ?? "");
  const monthTitle = monthSwitcherText(
    month,
    today,
    line ? lineRules(line, calendar) : rules,
    { menu: false },
  ).title;
  const edit = () =>
    line &&
    router.push({ pathname: "/plan/line/[id]", params: { id: line.id } });
  // The override and moving money are commands, offline too (line-actions.ts).
  const actions = lineActivityActions({
    lineId: line?.id ?? (lineId as Id),
    moveAmount: header?.move ?? null,
    putOverride: async (id, m, amount) => {
      await writes.run({
        type: "lineOverride.put",
        lineId: id,
        month: m,
        body: { amount },
      });
    },
    refresh: refreshLocal,
    show: snackbar.show,
    edit,
    setSheet,
  });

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
        {header.over ? <OverSentence text={header.over} /> : null}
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

  const move = async (sent: SheetMove) => {
    if (!line) return;
    const answer = await writes.moveMoney({
      ...sent,
      month,
      toLineId: line.id,
    });
    const fromName =
      data.lines.find((l) => l.id === sent.fromLineId)?.name ?? "";
    snackbar.show({
      message: movedMessage(sent.amount, fromName, line.name),
      action: {
        label: HOME_COPY.undo,
        onPress: () => settle(writes.undoMove(answer.previous)),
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
          lineMenu({
            month,
            closed,
            planned: line ? plannedIn(line, month, ctx.counted) : false,
            canMove: Boolean(header?.move),
          }).map(({ label, action }) => ({
            label,
            onPress: () => actions.onMenu(action),
          })),
        ]}
      />
      {sheet?.kind === "override" && line ? (
        <OverrideSheet
          line={line}
          month={sheet.month}
          current={bounds.current}
          fixed={sheet.fixed}
          onClose={actions.closeSheet}
          onSave={actions.saveOverride}
        />
      ) : null}
      {sheet?.kind === "move" && input && line ? (
        <MoveSheet
          input={input}
          ctx={homeContext(data, today)}
          target={{ lineId: line.id, amount: sheet.amount }}
          onClose={actions.closeSheet}
          onMove={move}
          onUncertain={actions.onUncertain}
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
          <Text style={{ color: theme.pocket.ink }}>
            {widenSeparators(p.spent, amountTextStyle("body", "real"))}
          </Text>
          <Text style={{ color: theme.colors.onSurfaceVariant }}>
            {" sur "}
          </Text>
          <Text style={{ color: theme.pocket.pencil }}>
            {widenSeparators(p.planned, amountTextStyle("body", "real"))}
          </Text>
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
