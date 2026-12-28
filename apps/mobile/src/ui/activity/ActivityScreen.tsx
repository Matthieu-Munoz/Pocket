// Local-first budget month. Search and an open transaction keep their own
// state while the dock remains attached to this tab.

import {
  type ActivityDuplicate,
  type ActivityFilter,
  type ActivitySegment,
  activityFilterMonths,
  activityMonthTotals,
  activityPocket,
  addDateIn,
  backToNowLabel,
  type Id,
  type IsoDate,
  type LocalState,
  type MonthKey,
  type MonthStartRule,
  monthSwitcherText,
  monthWords,
} from "@pocket/shared";
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { type ScrollViewInstance, StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { useBackToNow, useHideBottomChrome } from "../bars/chrome";
import { HomeHeader } from "../bars/Headers";
import { MonthNote } from "../bars/MonthNote";
import { closedMonths } from "../bars/month-list";
import { COPY } from "../copy";
import { DiscoveryMouth } from "../discover/DiscoveryMouth";
import { useStoreData, useTodayBundle } from "../home/store-data";
import { noteOwnChange } from "../own-change";
import { monthDirection } from "../plan/choreography";
import {
  type MonthBounds,
  monthBounds,
  rulesOrDefault,
} from "../plan/plan-data";
import { EmptyState } from "../pocket/EmptyState";
import { useSessionSet } from "../session-store";
import { useSharedMonth } from "../shared-month";
import { Arrival, Arrive } from "../system/Arrive";
import { IconButton } from "../system/IconButton";
import { useListFade } from "../system/list-fade";
import { Refreshable } from "../system/Refreshable";
import { RowMotion } from "../system/RowMotion";
import { Screen, ScreenScrollView } from "../system/Screen";
import { SharedAxis } from "../system/SharedAxis";
import { StoreGate } from "../system/StoreGate";
import { useSnackbar } from "../system/snackbar";
import { ActivityPocketView } from "./ActivityPocketView";
import { ActivitySkeleton } from "./ActivitySkeleton";
import { useSearchBack } from "./back";
import { ACTIVITY_COPY as C, seePlanOf } from "./copy";
import { DuplicateSheet } from "./DuplicateSheet";
import { groupByDay } from "./days";
import { EmptyMonth } from "./EmptyMonth";
import { isSearching, NO_FILTERS, searchContext } from "./filters";
import type { HeaderProgress } from "./line-header-model";
import { pushDays } from "./list-items";
import { useMovingRows } from "./list-motion";
import { boardParts, filterChange } from "./month-board";
import { activityNote, monthRows } from "./month-rows";
import { useActivityReturn } from "./ReturnTint";
import { SearchView } from "./SearchView";
import {
  keptDuplicates,
  useSessionFilters,
  useSessionSearchOpen,
} from "./session";
import { useDelete } from "./useDelete";
import { NO_OLDER } from "./useOlderMonth";

/** The lines with spending in the month: _Hors plan_ has no colour. */
const coloursOf = (segments: readonly ActivitySegment[]) =>
  segments.filter((s) => s.group !== null && s.amount > 0).length;

/** Search and the month aren't beside each other: one fades to the other. */
const inPlace = () => 0 as const;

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
  // The pocket's filter, kept from one month to another that has its rows.
  const [kept, keep] = useState<ActivityFilter | null>(null);
  const holding = useTodayBundle(
    useCallback(
      (state: LocalState) => (kept ? activityFilterMonths(state, kept) : null),
      [kept],
    ),
  );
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

  const board =
    data && rules && bounds && month ? { data, rules, bounds, month } : null;
  const search = searching && data && first;

  return (
    <GestureHandlerRootView style={styles.root}>
      <Arrival ready={board !== null}>
        <SharedAxis
          at={search ? "search" : "month"}
          direction={inPlace}
          style={styles.root}
        >
          {search ? (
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
              <StoreGate
                data={board}
                failed={!loading}
                skeleton={<ActivitySkeleton />}
              >
                {(b) => (
                  <SharedAxis
                    at={b.month}
                    direction={monthDirection}
                    style={styles.root}
                  >
                    <MonthView
                      today={today}
                      {...b}
                      start={holding?.has(b.month) ? kept : null}
                      onFiltered={keep}
                      key={b.month}
                    />
                  </SharedAxis>
                )}
              </StoreGate>
            </Screen>
          )}
        </SharedAxis>
      </Arrival>
    </GestureHandlerRootView>
  );
}

/**
 * The month's board: its note, the pocket, the days. `focus` opens it in a
 * line's state (a line's operations, pushed from Home), with the line's
 * `week` when it is a weekly line in its month; there the line is the page,
 * and clearing it calls `onClose` (the page goes, as Back does). `start` is
 * the filter it opens on besides, and `onFiltered` hears each one it takes.
 * Back puts a filter away before it leaves.
 */
export function MonthView({
  data,
  today,
  rules,
  bounds,
  month,
  focus = null,
  week = null,
  start = focus,
  onFiltered,
  onClose,
}: {
  data: LocalData;
  today: IsoDate;
  rules: MonthStartRule[];
  bounds: MonthBounds;
  month: MonthKey;
  focus?: ActivityFilter | null;
  week?: HeaderProgress | null;
  start?: ActivityFilter | null;
  onFiltered?: (filter: ActivityFilter | null) => void;
  /** A line's page: what clearing its line does. */
  onClose?: () => void;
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
  const [filter, setFilter] = useState<ActivityFilter | null>(start);
  useEffect(() => onFiltered?.(filter), [filter, onFiltered]);
  const changeFilter = (next: ActivityFilter | null) => {
    const change = filterChange(focus, filter, next);
    noteOwnChange();
    if ("close" in change) onClose?.();
    else setFilter(change.filter as ActivityFilter | null);
  };
  useSearchBack(() => changeFilter(focus), filter !== focus);
  const [comparing, compare] = useState<ActivityDuplicate | null>(null);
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
  // What stays above the days whatever the filter, and the days.
  const head: ReactElement[] = [];
  const items: ReactElement[] = [];
  const text = monthSwitcherText(month, today, rules, { menu: false });
  const note = activityNote(text.note, future, rows?.length ?? 0);
  const parts = boardParts({
    monthRows: rows === null ? null : rows.length,
    days: days.length,
    focus,
    filter,
  });
  if (note && rows?.length)
    head.push(
      <Arrive key="note" index={0}>
        <MonthNote note={note} />
      </Arrive>,
    );
  if (model && parts.pocket)
    head.push(
      <Arrive key="board" index={head.length}>
        <ActivityPocketView
          board={model}
          ctx={ctx}
          filter={filter}
          onFilter={changeFilter}
          week={filter !== null && filter === focus ? week : null}
          month={
            future ? "future" : month < bounds.current ? "past" : "current"
          }
          duplicate={duplicate}
          compare={compare}
          discovery={
            // A line's own page has its one colour.
            focus
              ? undefined
              : (figure) => (
                  <DiscoveryMouth
                    screen="activity"
                    colours={filter ? 0 : coloursOf(model.segments)}
                    figure={figure}
                  />
                )
          }
        />
      </Arrive>,
    );
  useEffect(() => {
    if (returned?.repeat) {
      // Back to the board's own filter: none, or a line's page's line.
      setFilter(focus);
      scroll.current?.scrollTo({ y: 0, animated: false });
    }
  }, [returned, focus]);
  useEffect(() => {
    // A line's own page stays on its line, even with nothing on it yet.
    if (model && filter && filter !== focus && !model.rows.length)
      setFilter(focus);
  }, [filter, focus, model]);
  if (rows === null) {
    items.push(<ActivitySkeleton key="older" />);
  } else if (parts.empty === "filtered") {
    items.push(
      <EmptyState key="empty" variant="section" title={C.noResultsFilters} />,
    );
  } else if (parts.empty === "month") {
    items.push(
      <Arrive key="empty" index={head.length}>
        <EmptyMonth
          month={month}
          future={future}
          addOn={addDateIn(month, rules, today)}
          planLabel={seePlanOf(monthWords(month, bounds.current))}
        />
      </Arrive>,
    );
  } else {
    pushDays(items, [], days, {
      above: head.length,
      ctx,
      delivery: data.delivery,
      hide: focus ? (focus as Id) : undefined,
      onDelete: remove,
      closedAt: model?.closedAt,
      returned,
    });
  }

  const {
    scope,
    items: listed,
    cover,
  } = useListFade({
    scope: filter ?? "",
    items,
  });
  const list = useMovingRows(scope, listed);
  const above = [
    <RowMotion key="head" scope="head">
      {head}
    </RowMotion>,
    cover,
  ];

  return (
    <>
      <Refreshable>
        <ScreenScrollView
          ref={scroll}
          nestedScrollEnabled
          stickyHeaderIndices={list.headers.map((i) => above.length + i)}
        >
          {[...above, ...list.rows]}
        </ScreenScrollView>
      </Refreshable>
      {selected ? (
        <DuplicateSheet
          pair={selected}
          ctx={ctx}
          onClose={() => compare(null)}
          onRemove={remove}
          onKeep={(key) => {
            noteOwnChange();
            keptDuplicates.add(key);
            snackbar.show({
              message: C.keptBoth,
              action: {
                label: C.undo,
                onPress: () => keptDuplicates.remove(key),
              },
            });
          }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
