// Activity's search (patterns § Search and filter; activity.md § Search and
// filters): a full-screen Pocket view with `arrow_back` and the search pill
// _Rechercher une opération_ at the top, the filter chips beneath, then the
// summary row and the results across the cached months, grouped by month
// then day, newest first, in pages of 50. The query applies 250 ms after the
// last keystroke. Offline, a line says the search covers the cached months
// when the period reaches further. Back closes it and restores the month.
import {
  activitySummary,
  type IsoDate,
  type MonthKey,
  type Transaction,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { type ReactElement, useEffect, useMemo, useState } from "react";
import { BackHandler, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { LocalData } from "@/data/local";
import { useSyncStatus } from "@/data/sync";
import { textStyle } from "../fonts";
import { rulesOrDefault } from "../plan/plan-data";
import { EmptyState } from "../pocket/EmptyState";
import { Button } from "../system/Button";
import { IconButton } from "../system/IconButton";
import { ScreenScrollView } from "../system/Screen";
import { SearchField } from "../system/SearchField";
import { useTheme } from "../theme";
import { ACTIVITY_COPY as C, noResultsFor, summaryText } from "./copy";
import { groupByMonth } from "./days";
import { FilterChips, OfflineScope } from "./FilterChips";
import {
  type ActivityFilters,
  filterTransactions,
  isSearching,
  NO_FILTERS,
  reachesBeyondCache,
  searchContext,
  setFilterCount,
} from "./filters";
import { pushMonths } from "./list-items";
import { useDelete } from "./useDelete";

/** 250 ms after the last keystroke (patterns § What a query matches). */
const DEBOUNCE_MS = 250;
/** Results load in pages of 50 as you scroll. */
const PAGE = 50;
/** Load the next page this far (dp) before the end. */
const AHEAD = 600;

const newestFirst = (a: Transaction, b: Transaction) =>
  a.date !== b.date
    ? b.date.localeCompare(a.date)
    : b.createdAt.localeCompare(a.createdAt);

export function SearchView({
  data,
  today,
  first,
  filters,
  onFilters,
  onClose,
}: {
  data: LocalData;
  today: IsoDate;
  /** The first budget month (nothing exists before it). */
  first: MonthKey;
  filters: ActivityFilters;
  onFilters: (f: ActivityFilters) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const sync = useSyncStatus();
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

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const rules = useMemo(
    () => rulesOrDefault(data.rules, today),
    [data.rules, today],
  );
  const ctx = useMemo(
    () => searchContext({ ...data, rules }, today),
    [data, rules, today],
  );
  const searching = isSearching(filters);
  const found = useMemo(() => {
    if (!searching) return null;
    const { results, amountMatches } = filterTransactions(
      data.transactions,
      filters,
      ctx,
    );
    return { results: [...results].sort(newestFirst), amountMatches };
  }, [searching, data.transactions, filters, ctx]);
  // A new search starts at its first page.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset when the search changes
  useEffect(() => setPages(1), [filters]);

  const offline =
    sync.state === "offline" &&
    searching &&
    reachesBeyondCache(filters, data.months, first, ctx);

  const items: ReactElement[] = [];
  const sticky: number[] = [];
  if (found && found.results.length > 0) {
    const summary = activitySummary(found.results);
    items.push(
      <Text
        key="summary"
        accessibilityLiveRegion="polite"
        style={[
          textStyle("bodyMedium"),
          styles.summary,
          { color: colors.onSurfaceVariant },
        ]}
      >
        {summaryText(summary)}
      </Text>,
    );
    const shown = found.results.slice(0, pages * PAGE);
    pushMonths(items, sticky, groupByMonth(shown, today, rules), {
      ctx,
      delivery: data.delivery,
      onDelete: remove,
      query: filters.query,
      amountMatches: found.amountMatches,
    });
  } else if (found) {
    items.push(
      <NoResults key="none" filters={filters} onFilters={onFilters} />,
    );
  }
  const total = found?.results.length ?? 0;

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
            value={typed}
            onChange={setTyped}
            onClear={() => {
              setTyped("");
              onFilters({ ...filters, query: "" });
            }}
            autoFocus={filters.query === "" && setFilterCount(filters) === 0}
          />
        </View>
      </View>
      <FilterChips filters={filters} ctx={ctx} onChange={onFilters} />
      {offline ? <OfflineScope /> : null}
      <ScreenScrollView
        keyboardShouldPersistTaps="handled"
        stickyHeaderIndices={sticky}
        contentContainerStyle={styles.list}
        onScrollY={(y, height, viewport) => {
          if (pages * PAGE < total && y + viewport > height - AHEAD)
            setPages((p) => p + 1);
        }}
      >
        {items}
      </ScreenScrollView>
    </View>
  );
}

/**
 * No results (patterns § No results): with a query, _Aucune opération pour
 * « … »_ and _Effacer la recherche_ (or _Effacer les filtres_ first when
 * filters are set too); filters only, _Aucune opération avec ces filtres_.
 */
function NoResults({
  filters,
  onFilters,
}: {
  filters: ActivityFilters;
  onFilters: (f: ActivityFilters) => void;
}) {
  const query = filters.query.trim();
  const withFilters = setFilterCount(filters) > 0;
  const clearFilters = (
    <Button
      variant="text"
      label={C.clearFilters}
      onPress={() => onFilters({ ...NO_FILTERS, query: filters.query })}
    />
  );
  if (query === "")
    return (
      <EmptyState
        icon="search_off"
        title={C.noResultsFilters}
        action={clearFilters}
      />
    );
  return (
    <EmptyState
      icon="search_off"
      title={noResultsFor(query)}
      action={
        withFilters ? (
          clearFilters
        ) : (
          <Button
            variant="text"
            label={C.clearSearch}
            onPress={() => onFilters({ ...filters, query: "" })}
          />
        )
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
  summary: { paddingHorizontal: space[4], paddingTop: space[2] },
  list: { paddingBottom: space[20] },
});
