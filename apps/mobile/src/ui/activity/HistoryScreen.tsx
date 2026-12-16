// Like the search after a close, this one belongs only to its pushed screen.
// Back (arrow or hardware, handled by SearchView) returns to the detail.
import type { ComptesSelection, Id } from "@pocket/shared";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { deviceToday } from "@/data/today";
import { useStoreData } from "../home/store-data";
import { retryOpen } from "../plan/pocket-store";
import { EmptyState } from "../pocket/EmptyState";
import { Button } from "../system/Button";
import { Screen } from "../system/Screen";
import { ActivitySkeleton } from "./ActivitySkeleton";
import { ACTIVITY_COPY as C } from "./copy";
import { type ActivityFilters, NO_FILTERS } from "./filters";
import { SearchView } from "./SearchView";

export type HistoryTarget = ComptesSelection | { kind: "line"; id: Id };

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/accounts");
}

export function HistoryScreen({ subject }: { subject: HistoryTarget }) {
  const { data, loading } = useStoreData();
  // No period chip means every month, including the account's own months.
  const [filters, setFilters] = useState<ActivityFilters>(() => ({
    ...NO_FILTERS,
    [`${subject.kind}s`]: [subject.id],
  }));
  return (
    <GestureHandlerRootView style={styles.root}>
      {data ? (
        <SearchView
          data={data}
          today={deviceToday()}
          filters={filters}
          onFilters={setFilters}
          onClose={leave}
        />
      ) : (
        <Screen onBack={leave}>
          {loading ? (
            <ActivitySkeleton />
          ) : (
            <EmptyState
              icon="cloud_off"
              title={C.sectionFailed}
              action={
                <Button variant="text" label={C.retry} onPress={retryOpen} />
              }
            />
          )}
        </Screen>
      )}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
