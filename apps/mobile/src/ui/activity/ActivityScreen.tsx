// The Activity tab (activity.md § Android layout): the month's operations
// from the phone's cache with the queue applied (`useLocalData`), newest
// first, grouped by day under sticky headers. The month switcher under the
// title (R26) covers the first budget month to 12 months ahead; a future
// month has nothing yet, a past month outside the cache is fetched. Pull to
// refresh sends the queue and refetches; a failed refetch is the snackbar
// _Le serveur ne répond pas. Réessaie dans un moment._ (the cache stays).
// The Add button sits at the bottom end, above the snackbar.

import { PullToRefreshBox, RNHostView } from "@expo/ui/jetpack-compose";
import { fillMaxSize } from "@expo/ui/jetpack-compose/modifiers";
import {
  ERROR_MESSAGES,
  type IsoDate,
  type MonthKey,
  monthSwitcherText,
  monthWords,
  POCKET_TIME_ZONE,
  todayIn,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { type ReactElement, useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { type LocalData, useLocalData } from "@/data/local";
import { refresh } from "@/data/sync";
import { COPY } from "../copy";
import { MonthNote, MonthSwitcher } from "../plan/MonthSwitcher";
import { monthBounds, rulesOrDefault } from "../plan/plan-data";
import { EmptyState } from "../pocket/EmptyState";
import { AddButton } from "../system/AddButton";
import { Button } from "../system/Button";
import { PocketHost } from "../system/PocketHost";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { ActivitySkeleton } from "./ActivitySkeleton";
import { ACTIVITY_COPY as C, seePlanOf } from "./copy";
import { DayHeader } from "./DayHeader";
import {
  type DaySection,
  dayHeader,
  groupByDay,
  monthTransactions,
  type RowContext,
  rowContext,
  rowText,
} from "./days";
import { openAdd, openPlan, openTransaction } from "./routes";
import { useSessionMonth } from "./session";
import { TransactionRow } from "./TransactionRow";
import { useOlderMonth } from "./useOlderMonth";

/** _Ajouter une dépense_ (09-content § Navigation and titles: the Add button's name). */
const ADD_LABEL = C.addExpense;

/** Today in Europe/Paris, read again when the screen renders. */
function useToday(): IsoDate {
  return todayIn(POCKET_TIME_ZONE, new Date());
}

export function ActivityScreen() {
  const { data, loading, error } = useLocalData();
  const today = useToday();
  const snackbar = useSnackbar();
  return (
    <GestureHandlerRootView style={styles.root}>
      <Screen title={COPY.tabs.activity} topLevel>
        {data ? (
          <MonthView data={data} today={today} />
        ) : loading ? (
          <Loading />
        ) : (
          <EmptyState
            icon="cloud_off"
            title={error?.message ?? ERROR_MESSAGES.network}
            action={<RetryButton />}
          />
        )}
      </Screen>
      <View
        pointerEvents="box-none"
        style={[styles.dock, { bottom: space[4] + snackbar.height }]}
      >
        <AddButton label={ADD_LABEL} onPress={openAdd} />
      </View>
    </GestureHandlerRootView>
  );
}

/** Blank under 300 ms, then the skeleton (patterns § Loading). */
function Loading() {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), 300);
    return () => clearTimeout(timer);
  }, []);
  return late ? <ActivitySkeleton /> : null;
}

function RetryButton() {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="text"
      label={C.retry}
      loading={busy}
      onPress={() => {
        setBusy(true);
        refresh()
          .catch(() => {})
          .finally(() => setBusy(false));
      }}
    />
  );
}

/** Pull to refresh around the screen's list (system-components § Pull to refresh). */
function Refreshable({ children }: { children: ReactElement }) {
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <PocketHost style={styles.root}>
      <PullToRefreshBox
        isRefreshing={refreshing}
        onRefresh={() => {
          setRefreshing(true);
          refresh()
            .catch(() => snackbar.show({ message: ERROR_MESSAGES.network }))
            .finally(() => setRefreshing(false));
        }}
        indicator={{
          color: colors.primary,
          containerColor: colors.surfaceContainerHigh,
        }}
        modifiers={[fillMaxSize()]}
      >
        <RNHostView>{children}</RNHostView>
      </PullToRefreshBox>
    </PocketHost>
  );
}

function MonthView({ data, today }: { data: LocalData; today: IsoDate }) {
  const rules = useMemo(
    () => rulesOrDefault(data.rules, today),
    [data.rules, today],
  );
  const bounds = useMemo(
    () => monthBounds(data.rules, today),
    [data.rules, today],
  );
  const [picked, setPicked] = useSessionMonth();
  const month: MonthKey =
    picked && picked >= bounds.first && picked <= bounds.last
      ? picked
      : bounds.current;
  const ctx = useMemo(() => rowContext(data, today), [data, today]);
  const future = month > bounds.current;
  const cached = data.months.includes(month);
  const older = useOlderMonth(month, !future && !cached);
  const txs = useMemo(() => {
    if (future) return [];
    if (cached) return monthTransactions(data.transactions, month, rules);
    return older.state.status === "ready"
      ? monthTransactions(older.state.transactions, month, rules)
      : [];
  }, [future, cached, data.transactions, month, rules, older.state]);
  const days = useMemo(() => groupByDay(txs, today), [txs, today]);
  const text = monthSwitcherText(month, today, rules, { menu: false });

  const items: ReactElement[] = [
    <MonthSwitcher
      key="switcher"
      month={month}
      today={today}
      bounds={bounds}
      rules={rules}
      onChange={setPicked}
    />,
  ];
  if (text.note) items.push(<MonthNote key="note" note={text.note} />);
  const sticky: number[] = [];
  if (!cached && !future && older.state.status !== "ready") {
    items.push(
      older.state.status === "error" ? (
        <EmptyState
          key="older"
          variant="section"
          title={C.sectionFailed}
          action={
            <Button
              variant="text"
              label={C.retry}
              loading={older.state.retrying}
              onPress={older.retry}
            />
          }
        />
      ) : (
        <ActivitySkeleton key="older" />
      ),
    );
  } else if (days.length === 0) {
    items.push(
      <EmptyMonth
        key="empty"
        future={future}
        current={month === bounds.current}
        planLabel={seePlanOf(monthWords(month, bounds.current))}
      />,
    );
  } else {
    pushDays(items, sticky, days, ctx, data);
  }

  return (
    <Refreshable>
      <ScreenScrollView
        nestedScrollEnabled
        stickyHeaderIndices={sticky}
        contentContainerStyle={styles.list}
      >
        {items}
      </ScreenScrollView>
    </Refreshable>
  );
}

/** Day headers (sticky) and their rows, appended to the scroll view's children. */
function pushDays(
  items: ReactElement[],
  sticky: number[],
  days: DaySection[],
  ctx: RowContext,
  data: LocalData,
) {
  for (const day of days) {
    sticky.push(items.length);
    items.push(
      <DayHeader
        key={`h-${day.key}`}
        label={day.label}
        header={dayHeader(day)}
      />,
    );
    for (const tx of day.transactions) {
      items.push(
        <TransactionRow
          key={tx.id}
          text={rowText(tx, ctx, data.delivery[tx.id])}
          onPress={() => openTransaction(tx.id)}
        />,
      );
    }
  }
}

function EmptyMonth({
  future,
  current,
  planLabel,
}: {
  future: boolean;
  current: boolean;
  planLabel: string;
}) {
  // Current month: the one action to add; a past month says the headline
  // only; a future month offers its plan (activity.md § States).
  const action = future ? (
    <Button variant="text" label={planLabel} onPress={openPlan} />
  ) : current ? (
    <Button variant="tonal" label={C.addExpense} onPress={openAdd} />
  ) : undefined;
  return (
    <EmptyState icon="receipt_long" title={C.emptyMonth} action={action} />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  // Lists end with `space.20` (04-layout § Android compact window), clear of the Add button.
  list: { paddingBottom: space[20] },
  dock: { position: "absolute", right: space[4] },
});
