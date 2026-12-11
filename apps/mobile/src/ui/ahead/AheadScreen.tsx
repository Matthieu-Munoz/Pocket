// Plan's _À venir_ segment (ahead.md § Android layout: coming months,
// § States; plan.md § Android layout). The title row _Plan_ with `autorenew`
// and `more_vert`, and no month strip: the list shows many months. Then the
// segment on _À venir_, _Les mois à venir_ `titleMedium` with _Calculés à
// partir du plan._ `bodySmall` in pencil, and the 12 coming months from the
// phone's cache, so it reads the same offline. A row opens its month on Home.
//
// States: before the first data, 12 skeleton rows; with no plan, the empty
// state _Rien de prévu pour l’instant_ with _Ajouter une ligne_ (online only,
// as Plan's other writes).
import { corner, size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalData } from "@/data/local";
import { deviceToday } from "@/data/today";
import { COPY } from "../copy";
import { textStyle } from "../fonts";
import { PLAN_COPY } from "../plan/copy";
import { BAR_MENU_ANCHOR, OverflowMenu } from "../plan/OverflowMenu";
import { useOnline } from "../plan/useOnline";
import { EmptyState } from "../pocket/EmptyState";
import { Button } from "../system/Button";
import { IconButton } from "../system/IconButton";
import { Refreshable } from "../system/Refreshable";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { AHEAD_COPY, aheadView } from "./ahead-model";
import { ComingMonthRow } from "./ComingMonthRow";
import { openComingMonth } from "./open-month";
import { PlanViewSegment } from "./PlanViewSegment";
import { takeViewSwitch, viewEntering } from "./view-switch";

/** One skeleton row per coming month (12), keyed by position. */
const SKELETON_ROWS = Array.from({ length: 12 }, (_, i) => `skeleton-${i}`);

/** Plan's writes go online; offline they say so (plan.md § States). */
function useGuard() {
  const online = useOnline();
  const snackbar = useSnackbar();
  return (action: () => void) => () => {
    if (online) action();
    else snackbar.show({ message: PLAN_COPY.offlinePlan });
  };
}

const newLine = () =>
  router.push({ pathname: "/plan/line/[id]", params: { id: "new" } });

export function AheadScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const guard = useGuard();
  const { data } = useLocalData();
  const today = deviceToday();
  const [menuOpen, setMenuOpen] = useState(false);
  // From Lignes: the months come in from the right (shared axis X).
  const reduced = useReducedMotion();
  const [enter] = useState(() => viewEntering(takeViewSwitch(), reduced));
  const view = useMemo(
    () => (data ? aheadView(data, today) : null),
    [data, today],
  );
  return (
    <View style={styles.root}>
      <Screen
        tab="plan"
        title={COPY.tabs.plan}
        actions={
          <>
            <IconButton
              icon="autorenew"
              label={PLAN_COPY.subscriptions}
              onPress={() => router.push("/subscriptions")}
            />
            <IconButton
              icon="more_vert"
              label={PLAN_COPY.moreActions}
              onPress={() => setMenuOpen(true)}
            />
          </>
        }
      >
        <Refreshable>
          <ScreenScrollView nestedScrollEnabled>
            <PlanViewSegment value="ahead" />
            <Animated.View entering={enter}>
              {view === null ? (
                <AheadSkeleton />
              ) : view.kind === "empty" ? (
                <EmptyState
                  icon="calendar_view_month"
                  title={AHEAD_COPY.empty}
                  action={
                    <Button
                      variant="tonal"
                      label={AHEAD_COPY.addLine}
                      onPress={guard(newLine)}
                    />
                  }
                />
              ) : (
                <View style={styles.list}>
                  <View style={styles.heading}>
                    <Text
                      accessibilityRole="header"
                      style={[
                        textStyle("titleMedium"),
                        { color: theme.colors.onSurface },
                      ]}
                    >
                      {AHEAD_COPY.title}
                    </Text>
                    <Text
                      style={[
                        textStyle("bodySmall"),
                        { color: theme.pocket.pencil },
                      ]}
                    >
                      {AHEAD_COPY.subtitle}
                    </Text>
                  </View>
                  {view.rows.map((row, index) => (
                    <ComingMonthRow
                      key={row.month}
                      row={row}
                      index={index}
                      onOpen={openComingMonth}
                    />
                  ))}
                </View>
              )}
            </Animated.View>
          </ScreenScrollView>
        </Refreshable>
      </Screen>
      <OverflowMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        anchor={[BAR_MENU_ANCHOR, { top: insets.top + size.topAppBarCompact }]}
        groups={[
          [
            { label: PLAN_COPY.newLine, onPress: guard(newLine) },
            {
              label: PLAN_COPY.instalment,
              onPress: guard(() => router.push("/plan/instalment/new")),
            },
            {
              label: PLAN_COPY.setAside,
              onPress: guard(() => router.push("/plan/set-aside/new")),
            },
            {
              label: PLAN_COPY.newGroup,
              onPress: guard(() =>
                router.push({
                  pathname: "/plan/group/[id]",
                  params: { id: "new" },
                }),
              ),
            },
          ],
        ]}
      />
    </View>
  );
}

/** 12 skeleton rows (ahead.md § States, Loading): static bars. */
function AheadSkeleton() {
  const { colors } = useTheme();
  const bar = (width: number | `${number}%`, height: number) => (
    <View
      style={{
        width,
        height,
        borderRadius: corner.small,
        backgroundColor: colors.surfaceContainerHigh,
      }}
    />
  );
  return (
    <View accessible accessibilityLabel={COPY.loading} style={styles.list}>
      {SKELETON_ROWS.map((key) => (
        <View key={key} testID="skeleton-row" style={styles.skeletonRow}>
          <View style={styles.skeletonHead}>
            {bar(112, 16)}
            {bar(96, 16)}
          </View>
          {bar("100%", 6)}
          {bar(200, 12)}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  list: { paddingTop: space[2] },
  heading: {
    paddingHorizontal: space[4],
    paddingBottom: space[2],
    gap: space[1],
  },
  skeletonRow: {
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    gap: space[2],
  },
  skeletonHead: { flexDirection: "row", justifyContent: "space-between" },
});
