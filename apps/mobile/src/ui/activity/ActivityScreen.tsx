// The Activity tab (activity.md § Android layout): the month's operations
// from the phone's cache with the queue applied (`useLocalData`), newest
// first, grouped by day under sticky headers. The month switcher under the
// title (R26) covers the first budget month to 12 months ahead; a future
// month lists what already counts for it, a past month outside the cache is
// fetched (`monthRows`). Pull to refresh sends the queue and refetches; a
// failed refetch is the snackbar _Le serveur ne répond pas. Réessaie dans un
// moment._ (the cache stays).
// The header (bars spec § Header, Activité and Plan) is the title row with
// `search` and `more_vert` (_Faire le point_, weekly-check-in.md § Entry
// points), collapsing on scroll, over the sticky month strip, the sync
// status at the end of its range line. The chips under it have no _Période_
// (the header sets the month); it comes back in search. Add is the dock's;
// search hides the dock.

import { PullToRefreshBox, RNHostView } from "@expo/ui/jetpack-compose";
import { fillMaxSize } from "@expo/ui/jetpack-compose/modifiers";
import {
  backToNowLabel,
  CHECKIN_COPY,
  ERROR_MESSAGES,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  monthSwitcherText,
  monthWords,
} from "@pocket/shared";
import { size } from "@pocket/tokens";
import { router } from "expo-router";
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type LocalData, useLocalData } from "@/data/local";
import { refresh } from "@/data/sync";
import { deviceToday } from "@/data/today";
import { useBackToNow, useHideBottomChrome } from "../bars/chrome";
import { MonthStripHeader } from "../bars/Headers";
import { MonthNote } from "../bars/MonthNote";
import { closedMonths } from "../bars/month-list";
import { COPY } from "../copy";
import { BAR_MENU_ANCHOR, OverflowMenu } from "../plan/OverflowMenu";
import {
  type MonthBounds,
  monthBounds,
  rulesOrDefault,
} from "../plan/plan-data";
import { EmptyState } from "../pocket/EmptyState";
import { useSessionSet } from "../session-store";
import { useSharedMonth } from "../shared-month";
import { Button } from "../system/Button";
import { IconButton } from "../system/IconButton";
import { PocketHost } from "../system/PocketHost";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { ActivitySkeleton } from "./ActivitySkeleton";
import { ACTIVITY_COPY as C, seePlanOf } from "./copy";
import { groupByDay } from "./days";
import { FilterChips } from "./FilterChips";
import {
  type ActivityFilters,
  isSearching,
  NO_FILTERS,
  searchContext,
} from "./filters";
import { pushDays } from "./list-items";
import { activityNote, isOlderMonth, monthRows } from "./month-rows";
import { openAdd, openPlan } from "./routes";
import { SearchView } from "./SearchView";
import { useSessionFilters, useSessionSearchOpen } from "./session";
import { useDelete } from "./useDelete";
import { hiddenFetched, useOlderMonth } from "./useOlderMonth";

/** Today (`deviceToday`: the pinned day in a dev build), read again when the screen renders. */
function useToday(): IsoDate {
  return deviceToday();
}

export function ActivityScreen() {
  const { data, loading, error } = useLocalData();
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
  const [menuOpen, setMenuOpen] = useState(false);
  const insets = useSafeAreaInsets();
  return (
    <GestureHandlerRootView style={styles.root}>
      {searching && data && first ? (
        <SearchView
          data={data}
          today={today}
          first={first}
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
              <MonthStripHeader
                title={COPY.tabs.activity}
                actions={
                  <>
                    <IconButton
                      icon="search"
                      label={C.search}
                      onPress={() => setSearchOpen(true)}
                    />
                    <IconButton
                      icon="more_vert"
                      label={C.moreActions}
                      onPress={() => setMenuOpen(true)}
                    />
                  </>
                }
                model={{
                  month,
                  today,
                  rules,
                  bounds,
                  closed,
                  onChange: setPicked,
                  sync: data,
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
              filters={filters}
              onFilters={setFilters}
            />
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
      )}
      {searching ? null : (
        <OverflowMenu
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          anchor={[
            BAR_MENU_ANCHOR,
            { top: insets.top + size.topAppBarCompact },
          ]}
          groups={[
            [
              {
                label: CHECKIN_COPY.open,
                onPress: () => router.push("/check-in"),
              },
            ],
          ]}
        />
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
        // Material centres the indicator; expo/ui's default is topStart.
        contentAlignment="topCenter"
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

function MonthView({
  data,
  today,
  rules,
  bounds,
  month,
  filters,
  onFilters,
}: {
  data: LocalData;
  today: IsoDate;
  rules: MonthStartRule[];
  bounds: MonthBounds;
  month: MonthKey;
  filters: ActivityFilters;
  onFilters: (f: ActivityFilters) => void;
}) {
  const ctx = useMemo(
    () => searchContext({ ...data, rules }, today),
    [data, rules, today],
  );
  const future = month > bounds.current;
  const fetched = isOlderMonth(month, bounds.current, data.months);
  const older = useOlderMonth(month, fetched, data.delivery);
  // Rows of a fetched month deleted here (the cache's leave through the queue).
  const hidden = useSessionSet(hiddenFetched);
  const remove = useDelete();
  const rows = useMemo(
    () =>
      monthRows({
        month,
        current: bounds.current,
        rules,
        cachedMonths: data.months,
        transactions: data.transactions,
        older: older.state,
        hidden,
      }),
    [month, bounds, rules, data, older.state, hidden],
  );
  const days = useMemo(() => groupByDay(rows ?? [], today), [rows, today]);
  const text = monthSwitcherText(month, today, rules, { menu: false });

  const items: ReactElement[] = [];
  const note = activityNote(text.note, future, rows?.length ?? 0);
  if (note) items.push(<MonthNote key="note" note={note} />);
  items.push(
    // No padding: the first day header brings its own 24dp, the chips' 48dp
    // targets 8 more.
    <View key="chips">
      <FilterChips
        filters={filters}
        ctx={ctx}
        onChange={onFilters}
        withPeriod={false}
      />
    </View>,
  );
  const sticky: number[] = [];
  if (rows === null) {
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
        month={month}
        future={future}
        current={month === bounds.current}
        planLabel={seePlanOf(monthWords(month, bounds.current))}
      />,
    );
  } else {
    pushDays(items, sticky, days, {
      ctx,
      delivery: data.delivery,
      onDelete: remove,
    });
  }

  return (
    <Refreshable>
      <ScreenScrollView nestedScrollEnabled stickyHeaderIndices={sticky}>
        {items}
      </ScreenScrollView>
    </Refreshable>
  );
}

function EmptyMonth({
  month,
  future,
  current,
  planLabel,
}: {
  month: MonthKey;
  future: boolean;
  current: boolean;
  planLabel: string;
}) {
  // Current month: the one action to add; a past month says the headline
  // only; a future month offers its plan (activity.md § States).
  const action = future ? (
    <Button variant="text" label={planLabel} onPress={() => openPlan(month)} />
  ) : current ? (
    <Button variant="tonal" label={C.addExpense} onPress={openAdd} />
  ) : undefined;
  return (
    <EmptyState icon="receipt_long" title={C.emptyMonth} action={action} />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
