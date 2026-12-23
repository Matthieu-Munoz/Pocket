// Activity filtered to _Ajoutée après clôture_ for a closed month (wave 5d,
// decision 1), pushed from the closed summary's _Modifié après clôture_
// (`openAfterClose`): Activity's search view with the filter set as a chip,
// over the summary, so Back (the bar's arrow or the system's) returns to the
// summary, as on the web. Clearing the chip leaves an ordinary search; the
// Activity tab's own search is untouched.
import type { MonthKey } from "@pocket/shared";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { deviceToday } from "@/data/today";
import { useStoreData } from "../home/store-data";
import { monthBounds } from "../plan/plan-data";
import { Arrival } from "../system/Arrive";
import {
  type ActivityFilters,
  afterCloseFiltersFor,
  NO_FILTERS,
} from "./filters";
import { SearchView } from "./SearchView";

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/activity");
}

export function AfterCloseScreen({ month }: { month: MonthKey | null }) {
  const { data } = useStoreData();
  const today = deviceToday();
  const first = useMemo(
    () => (data ? monthBounds(data.rules, today).first : null),
    [data, today],
  );
  // The filter from the month's close until the owner changes it (the
  // cache may land after the screen).
  const [picked, setPicked] = useState<ActivityFilters | null>(null);
  const filters =
    picked ??
    (data && month ? afterCloseFiltersFor(data.closes, month) : null) ??
    NO_FILTERS;
  return (
    <GestureHandlerRootView style={styles.root}>
      {data && first ? (
        <Arrival>
          <SearchView
            data={data}
            today={today}
            filters={filters}
            onFilters={setPicked}
            onClose={leave}
          />
        </Arrival>
      ) : null}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
