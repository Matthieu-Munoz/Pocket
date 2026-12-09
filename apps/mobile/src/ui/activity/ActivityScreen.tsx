// The Activity tab (activity.md § Android layout): the month's operations
// from the phone's cache with the queue applied (`useLocalData`), newest
// first, grouped by day under sticky headers. The month switcher under the
// title (R26) covers the first budget month to 12 months ahead; a future
// month lists what already counts for it, a past month outside the cache is
// fetched (`monthRows`). Pull to refresh sends the queue and refetches; a
// failed refetch is the snackbar _Le serveur ne répond pas. Réessaie dans un
// moment._ (the cache stays).
// The Add button sits at the bottom end, above the snackbar, extended
// (_Dépense_) like Home's: it folds to the 56dp pocket on a scroll down and
// extends on a scroll up (pocket-controls § Add button). The top app bar
// holds the sync status icon (when there is something to say), then search.

import { PullToRefreshBox, RNHostView } from "@expo/ui/jetpack-compose";
import { fillMaxSize } from "@expo/ui/jetpack-compose/modifiers";
import {
  ERROR_MESSAGES,
  type IsoDate,
  type MonthKey,
  monthSwitcherText,
  monthWords,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { type LocalData, useLocalData } from "@/data/local";
import { refresh } from "@/data/sync";
import { deviceToday } from "@/data/today";
import { COPY } from "../copy";
import { MonthNote, MonthSwitcher } from "../plan/MonthSwitcher";
import { monthBounds, rulesOrDefault } from "../plan/plan-data";
import { EmptyState } from "../pocket/EmptyState";
import { useSessionSet } from "../session-store";
import { useSharedMonth } from "../shared-month";
import { SyncStatusButton } from "../sync/SyncStatusButton";
import { AddButton, useScrollFold } from "../system/AddButton";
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

/** _Ajouter une dépense_ (09-content § Navigation and titles: the Add button's name). */
const ADD_LABEL = C.addExpense;

/** Today (`deviceToday`: the pinned day in a dev build), read again when the screen renders. */
function useToday(): IsoDate {
  return deviceToday();
}

export function ActivityScreen() {
  const { data, loading, error } = useLocalData();
  const today = useToday();
  const snackbar = useSnackbar();
  const [filters, setFilters] = useSessionFilters();
  const [searchOpen, setSearchOpen] = useSessionSearchOpen();
  const searching = data !== null && (searchOpen || isSearching(filters));
  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setFilters(NO_FILTERS);
  }, [setSearchOpen, setFilters]);
  const first = data ? monthBounds(data.rules, today).first : null;
  // The month's list starts over at the top after search: the button extends.
  const fold = useScrollFold();
  const resetFold = fold.reset;
  useEffect(() => {
    if (!searching) resetFold();
  }, [searching, resetFold]);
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
          title={COPY.tabs.activity}
          topLevel
          actions={
            data ? (
              <>
                <SyncStatusButton data={data} />
                <IconButton
                  icon="search"
                  label={C.search}
                  onPress={() => setSearchOpen(true)}
                />
              </>
            ) : null
          }
        >
          {data ? (
            <MonthView
              data={data}
              today={today}
              filters={filters}
              onFilters={setFilters}
              onScrollY={fold.onScrollY}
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
        <View
          pointerEvents="box-none"
          style={[styles.dock, { bottom: space[4] + snackbar.height }]}
        >
          <AddButton
            label={ADD_LABEL}
            onPress={openAdd}
            extended
            collapsed={fold.collapsed}
          />
        </View>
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
  filters,
  onFilters,
  onScrollY,
}: {
  data: LocalData;
  today: IsoDate;
  filters: ActivityFilters;
  onFilters: (f: ActivityFilters) => void;
  /** The list's scroll, for the Add button's fold. */
  onScrollY: (y: number) => void;
}) {
  const rules = useMemo(
    () => rulesOrDefault(data.rules, today),
    [data.rules, today],
  );
  const bounds = useMemo(
    () => monthBounds(data.rules, today),
    [data.rules, today],
  );
  const [picked, setPicked] = useSharedMonth();
  const month: MonthKey =
    picked && picked >= bounds.first && picked <= bounds.last
      ? picked
      : bounds.current;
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
  const note = activityNote(text.note, future, rows?.length ?? 0);
  if (note) items.push(<MonthNote key="note" note={note} />);
  items.push(
    <View key="chips" style={styles.chips}>
      <FilterChips filters={filters} ctx={ctx} onChange={onFilters} />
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
      <ScreenScrollView
        nestedScrollEnabled
        stickyHeaderIndices={sticky}
        contentContainerStyle={styles.list}
        onScrollY={onScrollY}
      >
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
  // Lists end with `space.20` (04-layout § Android compact window), clear of the Add button.
  list: { paddingBottom: space[20] },
  dock: { position: "absolute", right: space[4] },
  chips: { paddingBottom: space[2] },
});
