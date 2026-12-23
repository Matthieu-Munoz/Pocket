// Like the search after a close, this one belongs only to its pushed screen.
// Back (arrow or hardware, handled by SearchView) returns to the detail.
import type { ComptesSelection, Id, MonthKey, ReportBar } from "@pocket/shared";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { deviceToday } from "@/data/today";
import { useStoreData } from "../home/store-data";
import { Arrival } from "../system/Arrive";
import { Screen } from "../system/Screen";
import { StoreFailed } from "../system/StoreGate";
import { ActivitySkeleton } from "./ActivitySkeleton";
import { type ActivityFilters, NO_FILTERS, UNPLANNED } from "./filters";
import { SearchView } from "./SearchView";

export type HistoryTarget = ComptesSelection | { kind: "line"; id: Id };
type ReportTarget = {
  kind: "reportBar";
  bar: ReportBar;
  month: MonthKey | null;
  lines: Id[];
};

export function HistoryScreen({
  subject,
  since,
}: {
  subject: HistoryTarget | ReportTarget;
  /** The first month a figure of Rapports covers, when there may be older ones. */
  since?: MonthKey;
}) {
  function leave() {
    if (router.canGoBack()) router.back();
    else
      router.replace(subject.kind === "reportBar" ? "/reports" : "/accounts");
  }

  const { data, loading } = useStoreData();
  const [filters, setFilters] = useState<ActivityFilters>(() =>
    subject.kind === "reportBar"
      ? {
          ...NO_FILTERS,
          ...(since && { since }),
          report: { bar: subject.bar, month: subject.month },
          lines: subject.bar === "unplanned" ? [UNPLANNED] : subject.lines,
        }
      : {
          ...NO_FILTERS,
          ...(since && { since }),
          [`${subject.kind}s`]: [subject.id],
        },
  );
  return (
    <GestureHandlerRootView style={styles.root}>
      {data ? (
        <Arrival>
          <SearchView
            data={data}
            today={deviceToday()}
            filters={filters}
            onFilters={setFilters}
            onClose={leave}
          />
        </Arrival>
      ) : (
        <Screen onBack={leave}>
          {loading ? <ActivitySkeleton /> : <StoreFailed />}
        </Screen>
      )}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
