// Local-first budget month. Search and an open transaction keep their own
// state while the dock remains attached to this tab.

import { PullToRefreshBox, RNHostView } from "@expo/ui/jetpack-compose";
import { fillMaxSize } from "@expo/ui/jetpack-compose/modifiers";
import {
  type ActivityDuplicate,
  type ActivityFilter,
  activityMonthTotals,
  activityPocket,
  backToNowLabel,
  ERROR_MESSAGES,
  formatMoney,
  type Id,
  type IsoDate,
  type LocalState,
  type MonthKey,
  type MonthStartRule,
  monthSwitcherText,
  monthWords,
  POCKET_TIME_ZONE,
} from "@pocket/shared";
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { type ScrollViewInstance, StyleSheet, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { refreshLocal } from "@/data/local-store";
import { localController } from "@/data/local-store/device";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { useBackToNow, useHideBottomChrome } from "../bars/chrome";
import { HomeHeader } from "../bars/Headers";
import { MonthNote } from "../bars/MonthNote";
import { closedMonths } from "../bars/month-list";
import { COPY } from "../copy";
import { textStyle } from "../fonts";
import { useStoreData, useTodayBundle } from "../home/store-data";
import {
  type MonthBounds,
  monthBounds,
  rulesOrDefault,
} from "../plan/plan-data";
import { EmptyState } from "../pocket/EmptyState";
import { MoneyInText } from "../pocket/MoneyInText";
import { useSessionSet } from "../session-store";
import { useSharedMonth } from "../shared-month";
import { Button } from "../system/Button";
import { IconButton } from "../system/IconButton";
import { InfoSheet } from "../system/InfoSheet";
import { PocketHost } from "../system/PocketHost";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { ActivityPocketView } from "./ActivityPocketView";
import { ActivitySkeleton } from "./ActivitySkeleton";
import { ACTIVITY_COPY as C, seePlanOf } from "./copy";
import { activityRow, groupByDay } from "./days";
import { isSearching, NO_FILTERS, searchContext } from "./filters";
import { pushDays } from "./list-items";
import { activityNote, monthRows } from "./month-rows";
import { useActivityReturn } from "./ReturnTint";
import { openAdd, openPlan } from "./routes";
import { SearchView } from "./SearchView";
import {
  keptDuplicates,
  useSessionFilters,
  useSessionSearchOpen,
} from "./session";
import { useDelete } from "./useDelete";
import { NO_OLDER } from "./useOlderMonth";

/** No fetched row is hidden: every month is in the store. */
const NO_HIDDEN: ReadonlySet<Id> = new Set();

/** Today (`deviceToday`: the pinned day in a dev build), read again when the screen renders. */
function useToday(): IsoDate {
  return deviceToday();
}

export function ActivityScreen() {
  const { data, loading } = useStoreData();
  const today = useToday();
  const [filters, setFilters] = useSessionFilters();
  const [searchOpen, setSearchOpen] = useSessionSearchOpen();
  const searching = data !== null && (searchOpen || isSearching(filters));
  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setFilters(NO_FILTERS);
  }, [setSearchOpen, setFilters]);
  const rules = useMemo(
    () => (data ? rulesOrDefault(data.rules, today) : null),
    [data, today],
  );
  const bounds = useMemo(
    () => (data ? monthBounds(data.rules, today) : null),
    [data, today],
  );
  const first = bounds?.first ?? null;
  const totals = useTodayBundle(activityMonthTotals);
  const [picked, setPicked] = useSharedMonth();
  const month: MonthKey | null = bounds
    ? picked && picked >= bounds.first && picked <= bounds.last
      ? picked
      : bounds.current
    : null;
  const closed = useMemo(
    () => closedMonths(data?.closes ?? []),
    [data?.closes],
  );
  const away = bounds !== null && month !== null && month !== bounds.current;
  useBackToNow(
    "activity",
    away && rules ? backToNowLabel(today, rules) : null,
    () => setPicked(null),
  );
  // Search is a full-screen view: no dock, Add or accessory over it.
  useHideBottomChrome("activity", searching);

  return (
    <GestureHandlerRootView style={styles.root}>
      {searching && data && first ? (
        <SearchView
          data={data}
          today={today}
          filters={filters}
          onFilters={setFilters}
          onClose={closeSearch}
        />
      ) : (
        <Screen
          tab="activity"
          title={data ? undefined : COPY.tabs.activity}
          header={
            data && rules && bounds && month ? (
              <HomeHeader
                actions={
                  <IconButton
                    icon="search"
                    label={C.search}
                    onPress={() => setSearchOpen(true)}
                  />
                }
                model={{
                  month,
                  today,
                  rules,
                  bounds,
                  closed,
                  onChange: setPicked,
                  sync: data,
                  activityTotals: totals ?? undefined,
                }}
              />
            ) : undefined
          }
        >
          {data && rules && bounds && month ? (
            <MonthView
              data={data}
              today={today}
              rules={rules}
              bounds={bounds}
              month={month}
              key={month}
            />
          ) : loading ? (
            <Loading />
          ) : (
            <EmptyState
              icon="cloud_off"
              title={C.sectionFailed}
              action={<RetryButton />}
            />
          )}
        </Screen>
      )}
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
        // The store couldn't open: open it again.
        setBusy(true);
        localController()
          .open()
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
        // Material centres the indicator; expo/ui's default is topStart.
        contentAlignment="topCenter"
        onRefresh={() => {
          setRefreshing(true);
          refreshLocal()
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

function MonthView({
  data,
  today,
  rules,
  bounds,
  month,
}: {
  data: LocalData;
  today: IsoDate;
  rules: MonthStartRule[];
  bounds: MonthBounds;
  month: MonthKey;
}) {
  const ctx = useMemo(
    () => searchContext({ ...data, rules }, today),
    [data, rules, today],
  );
  const future = month > bounds.current;
  // Every month is in the store: none is fetched from the server.
  const remove = useDelete();
  const rows = useMemo(
    () =>
      monthRows({
        month,
        current: bounds.current,
        calendar: ctx.counted,
        cachedMonths: data.months,
        transactions: data.transactions,
        older: NO_OLDER,
        hidden: NO_HIDDEN,
      }),
    [month, bounds, ctx, data],
  );
  const [filter, setFilter] = useState<ActivityFilter | null>(null);
  const [comparing, compare] = useState<ActivityDuplicate | null>(null);
  const { colors } = useTheme();
  const kept = useSessionSet(keptDuplicates);
  const returned = useActivityReturn();
  const scroll = useRef<ScrollViewInstance>(null);
  const snackbar = useSnackbar();
  const model = useTodayBundle(
    useCallback(
      (state: LocalState) =>
        activityPocket(state, { today, month, rows: rows ?? [], filter }),
      [rows, filter, today, month],
    ),
  );
  const selected = model?.duplicates.find(
    (pair) => pair.key === comparing?.key,
  );
  const duplicate = model?.duplicates.find((pair) => !kept.has(pair.key));
  const days = useMemo(
    () => groupByDay(model?.rows ?? [], today),
    [model, today],
  );
  const items: ReactElement[] = [];
  const text = monthSwitcherText(month, today, rules, { menu: false });
  const note = activityNote(text.note, future, rows?.length ?? 0);
  if (note && rows?.length) items.push(<MonthNote key="note" note={note} />);
  if (model && rows?.length)
    items.push(
      <ActivityPocketView
        key="board"
        board={model}
        ctx={ctx}
        filter={filter}
        onFilter={setFilter}
        month={future ? "future" : month < bounds.current ? "past" : "current"}
        duplicate={duplicate}
        compare={compare}
      />,
    );
  useEffect(() => {
    if (returned?.repeat) {
      setFilter(null);
      scroll.current?.scrollTo({ y: 0, animated: false });
    }
  }, [returned]);
  useEffect(() => {
    if (model && filter && !model.rows.length) setFilter(null);
  }, [filter, model]);
  const sticky: number[] = [];
  if (rows === null) {
    items.push(<ActivitySkeleton key="older" />);
  } else if (days.length === 0) {
    items.push(
      <EmptyMonth
        key="empty"
        month={month}
        future={future}
        planLabel={seePlanOf(monthWords(month, bounds.current))}
      />,
    );
  } else {
    pushDays(items, sticky, days, {
      ctx,
      delivery: data.delivery,
      onDelete: remove,
      board: true,
      closedAt: model?.closedAt,
      returned,
    });
  }

  return (
    <>
      <Refreshable>
        <ScreenScrollView
          ref={scroll}
          nestedScrollEnabled
          stickyHeaderIndices={sticky}
        >
          {items}
        </ScreenScrollView>
      </Refreshable>
      {selected ? (
        <InfoSheet title="Noté deux fois ?" cross onClose={() => compare(null)}>
          {(close) => (
            <View style={{ gap: 12, paddingHorizontal: 16 }}>
              {[selected.first, selected.second].map((t, index) => (
                <View key={t.id} style={{ gap: 4 }}>
                  <Text
                    style={[
                      textStyle("titleMedium"),
                      { color: colors.onSurface },
                    ]}
                  >
                    {activityRow(t, ctx).primary} ·{" "}
                    <MoneyInText widenWith={textStyle("titleMedium")}>
                      {formatMoney(t.amount, { centsMode: "always" })}
                    </MoneyInText>
                  </Text>
                  <Text
                    style={[
                      textStyle("bodyMedium"),
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {index ? selected.secondDevice : selected.firstDevice} ·{" "}
                    {new Date(t.createdAt).toLocaleTimeString("fr-FR", {
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: POCKET_TIME_ZONE,
                    })}
                  </Text>
                </View>
              ))}
              <Button
                variant="primary"
                label="Supprimer le deuxième"
                onPress={() => {
                  close();
                  remove(selected.second);
                }}
              />
              <Button
                variant="text"
                label="Supprimer le premier"
                onPress={() => {
                  close();
                  remove(selected.first);
                }}
              />
              <Button
                variant="text"
                label="Garder les deux"
                onPress={() => {
                  close();
                  keptDuplicates.add(selected.key);
                  snackbar.show({
                    message: "Les deux sont gardés",
                    action: {
                      label: C.undo,
                      onPress: () => keptDuplicates.remove(selected.key),
                    },
                  });
                }}
              />
            </View>
          )}
        </InfoSheet>
      ) : null}
    </>
  );
}

function EmptyMonth({
  month,
  future,

  planLabel,
}: {
  month: MonthKey;
  future: boolean;

  planLabel: string;
}) {
  const action = future ? (
    <Button variant="tonal" label={planLabel} onPress={() => openPlan(month)} />
  ) : (
    <Button variant="tonal" label={C.addExpense} onPress={openAdd} />
  );
  const { pocket } = useTheme();
  return (
    <View style={{ padding: 32, gap: 16, alignItems: "center" }}>
      <Text style={[textStyle("bodyLarge"), { color: pocket.ink }]}>
        {C.emptyMonth}
      </Text>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
