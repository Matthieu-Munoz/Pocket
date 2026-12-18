// Plan's segmented buttons _Lignes | À venir_ (plan.md § Android layout: the
// first row of the content; ahead.md § Entry points). The choice is the
// route's `view` param (`/(tabs)/plan?view=ahead`), so _Voir la projection_
// can open the list and Android back keeps the tab's own history.
import { OUTLOOK_COPY } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { SegmentedButtons } from "../system/SegmentedButtons";
import { AHEAD_COPY } from "./ahead-model";
import { aheadOrigin } from "./open-month";
import { noteViewSwitch } from "./view-switch";

export type PlanViewName = "lines" | "ahead";

/** The `view` param as Plan reads it: anything but `ahead` is the lines. */
export function planViewOf(param: string | string[] | undefined): PlanViewName {
  return param === "ahead" ? "ahead" : "lines";
}

export function PlanViewSegment({ value }: { value: PlanViewName }) {
  return (
    <View style={styles.row}>
      {/* No group name: the title above says _Plan_ already (MF-1). */}
      <SegmentedButtons<PlanViewName>
        options={[
          { value: "lines", label: AHEAD_COPY.lines },
          { value: "ahead", label: OUTLOOK_COPY.title },
        ]}
        value={value}
        onChange={(next) => {
          noteViewSwitch(value, next);
          // Opened from Plan itself: Back from À venir stays on the tab.
          aheadOrigin.set(null);
          router.setParams({ view: next });
        }}
        testID="plan-view"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: space[4], paddingBottom: space[2] },
});
