// Local all-month search. A history route also supplies a fixed scope.

import type { Id, IsoDate } from "@pocket/shared";
import {
  type ActivityFilter,
  activityAmountMatches,
  activityPocket,
  budgetMonthOf,
  type LocalState,
  monthWords,
  REPORTS_COPY,
  searchAllTransactions,
  searchedTag,
  searchWithTag,
  type Tag,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Keyboard,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { LocalData } from "@/data/view";
import { keepTried } from "../discover/tried";
import { textStyle } from "../fonts";
import { useTodayStore } from "../home/store-data";
import { rulesOrDefault } from "../plan/plan-data";
import { EmptyState } from "../pocket/EmptyState";
import { Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { Fade } from "../system/Fade";
import { IconButton } from "../system/IconButton";
import { useListFade } from "../system/list-fade";
import { RowMotion } from "../system/RowMotion";
import { ScreenScrollView } from "../system/Screen";
import { SearchField } from "../system/SearchField";
import { StoreFailed } from "../system/StoreGate";
import { useTheme } from "../theme";
import { Choices, lineItems } from "./ActivityChoices";
import { ActivityPocketView } from "./ActivityPocketView";
import { useSearchBack } from "./back";
import { ACTIVITY_COPY as C, noResultsFor } from "./copy";
import { groupByMonth, searchPage } from "./days";
import {
  type ActivityFilters,
  filterTransactions,
  isSearching,
  searchContext,
  setFilterCount,
} from "./filters";
import { pushMonths } from "./list-items";
import { useMovingRows } from "./list-motion";
import { useActivityReturn } from "./ReturnTint";
import { TagMenu } from "./TagMenu";
import { useDelete } from "./useDelete";

/** 250 ms after the last keystroke (patterns § What a query matches). */
const DEBOUNCE_MS = 250;
/** Results load in pages of 50 as you scroll. */
const PAGE = 50;
/** Load the next page this far (dp) before the end. */
const AHEAD = 600;

export function SearchView({
  data,
  today,
  filters,
  onFilters,
  onClose,
}: {
  data: LocalData;
  today: IsoDate;
  filters: ActivityFilters;
  onFilters: (f: ActivityFilters) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [typed, setTyped] = useState(filters.query);
  const [pages, setPages] = useState(1);
  const remove = useDelete();

  // A query cleared from outside the field (_Effacer la recherche_).
  useEffect(() => setTyped(filters.query), [filters.query]);
  useEffect(() => {
    if (typed === filters.query) return;
    const timer = setTimeout(
      () => onFilters({ ...filters, query: typed }),
      DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [typed, filters, onFilters]);

  const rules = useMemo(
    () => rulesOrDefault(data.rules, today),
    [data.rules, today],
  );
  const ctx = useMemo(
    () => searchContext({ ...data, rules }, today),
    [data, rules, today],
  );
  const searching = isSearching(filters);
  const [filter, select] = useState<ActivityFilter | null>(null);
  // Back puts the pocket's filter away, then the search.
  useSearchBack(() => (filter ? select(null) : onClose()));
  const returned = useActivityReturn();
  const scroll = useRef<ScrollViewInstance>(null);
  const query = filters.query.trim();
  const searched = query !== "";
  useEffect(() => {
    if (searched) keepTried("search");
  }, [searched]);
  const scoped = setFilterCount(filters) > 0;
  const only = [...filters.lines, ...filters.accounts, ...filters.pots];
  const context = filters.report
    ? [
        REPORTS_COPY.bars[filters.report.bar],
        filters.report.month &&
          monthWords(filters.report.month, budgetMonthOf(today, rules)),
      ]
        .filter(Boolean)
        .join(" · ")
    : filters.afterClose
      ? C.addedAfterClose
      : [
          ...filters.lines.map((id) => ctx.lines.get(id as Id)?.name),
          ...filters.accounts.map((id) => ctx.accounts.get(id)?.name),
          ...filters.pots.map((id) => ctx.pots.get(id)?.name),
        ]
          .filter(Boolean)
          .join(", ");

  const { data: model, failed } = useTodayStore(
    useCallback(
      (state: LocalState) => {
        if (!searching) return null;
        const matches = query
          ? searchAllTransactions(state, { q: query }, null, today)
          : data.transactions;
        if (!Array.isArray(matches)) return null;
        const rows = scoped
          ? filterTransactions(matches, { ...filters, query: "" }, ctx).results
          : matches;
        return activityPocket(state, {
          today,
          month: budgetMonthOf(today, rules),
          rows,
          search: true,
          filter,
        });
      },
      [searching, today, rules, filters, query, ctx, scoped, data, filter],
    ),
  );
  const total = model?.rows.length ?? 0;
  useEffect(() => {
    if (!total && filter) select(null);
  }, [total, filter]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: jump only after choosing another result set
  useEffect(() => {
    setPages(1);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [filters, filter]);
  const months = useMemo(
    () => groupByMonth(model?.rows ?? [], today, ctx.counted),
    [model, today, ctx],
  );
  // A tag's rename follows into the search that names it; its delete clears
  // it. Read as they are then: _Annuler_ may come much later, even once this
  // search is closed (then it stays closed).
  const named = searchedTag(data.tags, typed);
  const [tagMenu, showTagMenu] = useState<Tag | null>(null);
  const closeTagMenu = useCallback(() => showTagMenu(null), []);
  const now = useRef<{
    filters: ActivityFilters;
    onFilters: (f: ActivityFilters) => void;
  } | null>(null);
  useEffect(() => {
    now.current = { filters, onFilters };
    return () => {
      now.current = null;
    };
  }, [filters, onFilters]);
  const tagChanged = useCallback((was: string, name: string | null) => {
    if (!now.current) return;
    const { filters: at, onFilters: change } = now.current;
    const query = searchWithTag(at.query, was, name);
    if (query === null) return;
    setTyped(query);
    change({ ...at, query });
  }, []);
  const { page, count } = searchPage(months, pages * PAGE);
  // What stays above the list whatever is typed, and the list.
  const head: ReactElement[] = [];
  const items: ReactElement[] = [];
  if (context)
    head.push(
      <Text
        key="scope"
        accessibilityRole="header"
        style={[
          textStyle("titleMedium"),
          {
            color: colors.onSurface,
            paddingHorizontal: space[4],
            paddingBottom: space[2],
          },
        ]}
      >
        {context}
      </Text>,
    );
  if (failed) {
    items.push(<StoreFailed key="failed" />);
  } else if (model && total > 0) {
    const amountMatches = new Set<Id>();
    if (query) {
      for (const month of page)
        for (const day of month.days)
          for (const tx of day.transactions)
            if (activityAmountMatches(tx.amount, query))
              amountMatches.add(tx.id);
    }
    head.push(
      <Arrive key="summary" index={head.length}>
        <ActivityPocketView
          board={model}
          search={query}
          ctx={ctx}
          filter={filter}
          onFilter={select}
          month="current"
        />
      </Arrive>,
    );
    pushMonths(items, [], page, {
      above: head.length,
      ctx,
      delivery: data.delivery,
      // One line, account or pot's history: no menu leads back to it.
      hide: only.length === 1 ? (only[0] as Id) : undefined,
      years: model.years,
      onDelete: remove,
      query,
      amountMatches,
      closes: data.closes,
      returned,
    });
  } else if (searching) {
    items.push(
      <NoResults key="none" filters={filters} onFilters={onFilters} />,
    );
  } else {
    const groups = [
      {
        label: C.tags,
        items: data.tags.map((t) => ({ ...t, icon: "sell" as const })),
      },
      { label: C.linesHeading, items: lineItems(data.lines, ctx) },
      {
        label: C.accountsHeading,
        items: data.accounts
          .filter((a) => a.archivedAt === null && a.kind !== "loan")
          .map((a) => ({ ...a, icon: "payments" as const })),
      },
    ];
    for (const group of groups) {
      if (group.items.length)
        items.push(
          <View
            key={group.label}
            style={{
              paddingHorizontal: space[4],
              paddingTop: space[4],
              gap: space[2] + space.half,
            }}
          >
            <Text
              accessibilityRole="header"
              style={[textStyle("titleMedium"), { color: colors.onSurface }]}
            >
              {group.label}
            </Text>
            <Choices
              items={group.items}
              single={group.label === C.tags}
              menu={
                group.label === C.tags
                  ? ({ id }, anchor, close) => {
                      const tag = data.tags.find((t) => t.id === id);
                      return tag ? (
                        <TagMenu
                          tag={tag}
                          anchor={anchor}
                          onChanged={tagChanged}
                          onClose={close}
                        />
                      ) : null;
                    }
                  : undefined
              }
              onPick={(item) => {
                Keyboard.dismiss();
                setTyped(item.name);
                onFilters({ ...filters, query: item.name });
              }}
            />
          </View>,
        );
    }
  }
  const {
    scope,
    items: listed,
    cover,
  } = useListFade({
    // The words as searched, not each space typed.
    scope: JSON.stringify([{ ...filters, query }, filter]),
    items,
  });
  const list = useMovingRows(scope, listed);
  const above = [
    <RowMotion key="head" scope="head" own={false}>
      {head}
    </RowMotion>,
    cover,
  ];
  return (
    <View
      style={[
        styles.root,
        { paddingTop: insets.top, backgroundColor: colors.surface },
      ]}
    >
      <View style={styles.bar}>
        <IconButton
          icon="arrow_back"
          label={C.back}
          onPress={onClose}
          color={colors.onSurface}
        />
        <View style={styles.field}>
          <SearchField
            label={C.searchPlaceholder}
            placeholder={C.searchExample}
            value={typed}
            onChange={(q) => {
              select(null);
              setTyped(q);
            }}
            onClear={() => {
              select(null);
              setTyped("");
              onFilters({ ...filters, query: "" });
            }}
            autoFocus={filters.query === "" && setFilterCount(filters) === 0}
          />
        </View>
        <Fade shown={named !== null}>
          {named ? (
            <IconButton
              icon="more_vert"
              label={C.moreActions}
              onPress={() => showTagMenu(named)}
            />
          ) : null}
        </Fade>
        {tagMenu ? (
          <TagMenu
            tag={tagMenu}
            anchor={styles.menu}
            onChanged={tagChanged}
            onClose={closeTagMenu}
          />
        ) : null}
      </View>

      <ScreenScrollView
        ref={scroll}
        style={styles.results}
        keyboardShouldPersistTaps="handled"
        stickyHeaderIndices={list.headers.map((i) => above.length + i)}
        contentContainerStyle={styles.list}
        onScrollY={(y, height, viewport) => {
          if (count < total && y + viewport > height - AHEAD)
            setPages(Math.floor(count / PAGE) + 1);
        }}
      >
        {[...above, ...list.rows]}
      </ScreenScrollView>
    </View>
  );
}

/** A history route is a fixed scope. Clearing the search stays inside it. */
function NoResults({
  filters,
  onFilters,
}: {
  filters: ActivityFilters;
  onFilters: (f: ActivityFilters) => void;
}) {
  const query = filters.query.trim();
  return (
    <EmptyState
      icon="search_off"
      title={query ? noResultsFor(query) : C.noResultsFilters}
      action={
        query ? (
          <Button
            variant="text"
            label={C.clearSearch}
            onPress={() => onFilters({ ...filters, query: "" })}
          />
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    paddingLeft: space[1],
    paddingRight: space[4],
    paddingVertical: space[2],
  },
  field: { flex: 1 },
  menu: { bottom: 0, right: space[4], width: size.touchTarget },
  results: { flex: 1 },

  list: { paddingBottom: space[20] },
});
