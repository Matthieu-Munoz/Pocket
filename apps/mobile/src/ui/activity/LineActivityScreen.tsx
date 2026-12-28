// Activity filtered by one line for a month (activity.md § Filtered by a
// line; home.md: "Activité filtered on it for the month, where _Modifier la
// ligne_ is"), pushed from Home's line rows: Activité's board for the month
// (`MonthView`) with the pocket in the line's state (a weekly line's week
// in it, activity.md § Filtered by a line), the line's name and
// month as the title, and in the ⋮ _Modifier la ligne_, _Changer pour ce
// mois seulement_ (the month override sheet, month fixed) and, when over,
// _Prendre sur une autre ligne_ (the shared `lineActivityMenu`, with Add on
// the line and the month first). `unplanned` is _Hors plan_.
import {
  HOME_COPY,
  type Id,
  type IsoDate,
  type LocalState,
  lineActivityMenu,
  lineRules,
  type MonthKey,
  monthSwitcherText,
  movedMessage,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { refreshLocal } from "@/data/local-store";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { keepMonthChanged } from "../discover/tried";
import { textStyle } from "../fonts";
import { homeContext } from "../home/home-model";
import { useStoreData, useTodayBundle } from "../home/store-data";
import { writes } from "../home/writes";
import { PLAN_COPY } from "../plan/copy";
import { OverrideSheet } from "../plan/OverrideSheet";
import { monthBounds, rulesOrDefault } from "../plan/plan-data";
import { MoveSheet, type SheetMove } from "../pocket/MoveSheet";
import { settle } from "../settle";
import { Arrival } from "../system/Arrive";
import { IconButton } from "../system/IconButton";
import { OverflowMenu } from "../system/OverflowMenu";
import { Screen } from "../system/Screen";
import { StoreGate } from "../system/StoreGate";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { MonthView } from "./ActivityScreen";
import { ActivitySkeleton } from "./ActivitySkeleton";
import { type LineSheet, lineActivityActions } from "./line-actions";
import { lineActivityInput } from "./line-activity-input";
import { lineHeaderModel, lineHeaderMonth } from "./line-header-model";
import { openAddOn } from "./routes";

export function LineActivityScreen({
  lineId,
  month,
}: {
  lineId: Id | "unplanned";
  month: MonthKey | null;
}) {
  const { data, error } = useStoreData();
  const today = deviceToday();
  if (!data) {
    return (
      <Screen title="" onBack={() => router.back()}>
        <StoreGate
          data={data}
          failed={error !== null}
          skeleton={<ActivitySkeleton />}
        >
          {() => null}
        </StoreGate>
      </Screen>
    );
  }
  return (
    <LineActivity data={data} lineId={lineId} month={month} today={today} />
  );
}

function LineActivity({
  data,
  lineId,
  month: asked,
  today,
}: {
  data: LocalData;
  lineId: Id | "unplanned";
  month: MonthKey | null;
  today: IsoDate;
}) {
  const theme = useTheme();
  const snackbar = useSnackbar();
  const rules = useMemo(
    () => rulesOrDefault(data.rules, today),
    [data.rules, today],
  );
  const bounds = useMemo(
    () => monthBounds(data.rules, today),
    [data.rules, today],
  );
  const line =
    lineId === "unplanned" ? null : data.lines.find((l) => l.id === lineId);
  // The line's calendar: its account may start its months on its own day.
  const calendar = useMemo(
    () => ({ rules, accounts: data.accounts }),
    [rules, data.accounts],
  );
  const month = asked ?? lineHeaderMonth(line ?? null, today, calendar);
  // The month's engine input from the store, any month (the header, the move).
  // Its reads in one read scope (F2-8).
  const buildInput = useCallback(
    (state: LocalState) => lineActivityInput(state, month),
    [month],
  );
  const input = useTodayBundle(buildInput);
  const header =
    lineId !== "unplanned" && input
      ? lineHeaderModel(input, lineId, today)
      : null;
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState<LineSheet | null>(null);
  const items = useTodayBundle(
    useCallback(
      (state: LocalState) =>
        lineId === "unplanned"
          ? null
          : lineActivityMenu(state, { lineId, month, today }),
      [lineId, month, today],
    ),
  )?.items;

  const title =
    lineId === "unplanned" ? HOME_COPY.sections.unplanned : (line?.name ?? "");
  const monthTitle = monthSwitcherText(
    month,
    today,
    line ? lineRules(line, calendar) : rules,
    { menu: false },
  ).title;
  const edit = () =>
    line &&
    router.push({ pathname: "/plan/line/[id]", params: { id: line.id } });
  // The override and moving money are commands, offline too (line-actions.ts).
  const actions = lineActivityActions({
    lineId: line?.id ?? (lineId as Id),
    putOverride: async (id, m, amount) => {
      await writes.run({
        type: "lineOverride.put",
        lineId: id,
        month: m,
        body: { amount },
      });
      keepMonthChanged(amount);
    },
    refresh: refreshLocal,
    show: snackbar.show,
    edit,
    add: ({ type, date }) => {
      if (line) openAddOn({ type, line: line.id, date });
    },
    setSheet,
  });

  const move = async (sent: SheetMove) => {
    if (!line) return;
    const answer = await writes.moveMoney({
      ...sent,
      month,
      toLineId: line.id,
    });
    const fromName =
      data.lines.find((l) => l.id === sent.fromLineId)?.name ?? "";
    snackbar.show({
      message: movedMessage(sent.amount, fromName, line.name),
      action: {
        label: HOME_COPY.undo,
        onPress: () => settle(writes.undoMove(answer.previous)),
      },
    });
  };

  return (
    <GestureHandlerRootView style={styles.flex}>
      <Screen
        titleContent={
          <View accessible accessibilityRole="header">
            <Text
              numberOfLines={1}
              style={[
                textStyle("titleLarge"),
                { color: theme.colors.onSurface },
              ]}
            >
              {title}
            </Text>
            <Text
              style={[
                textStyle("bodySmall"),
                { color: theme.colors.onSurfaceVariant },
              ]}
            >
              {monthTitle}
            </Text>
          </View>
        }
        onBack={() => router.back()}
        actions={
          line ? (
            <IconButton
              icon="more_vert"
              label={PLAN_COPY.moreOptions}
              onPress={() => setMenu(true)}
            />
          ) : null
        }
      >
        <Arrival>
          <MonthView
            data={data}
            today={today}
            rules={rules}
            bounds={bounds}
            month={month}
            focus={lineId}
            week={header?.week ?? null}
            onClose={() => router.back()}
            key={month}
          />
        </Arrival>
      </Screen>
      <OverflowMenu
        open={menu}
        onClose={() => setMenu(false)}
        anchor={styles.menuAnchor}
        groups={[
          (items ?? []).map(({ label, action }) => ({
            label,
            onPress: () => actions.onMenu(action),
          })),
        ]}
      />
      {sheet?.kind === "override" && line ? (
        <OverrideSheet
          line={line}
          month={sheet.month}
          current={bounds.current}
          fixed={sheet.fixed}
          onClose={actions.closeSheet}
          onSave={actions.saveOverride}
        />
      ) : null}
      {sheet?.kind === "move" && input && line ? (
        <MoveSheet
          input={input}
          ctx={homeContext(data, today)}
          target={{ lineId: line.id, amount: sheet.amount }}
          onClose={actions.closeSheet}
          onMove={move}
          onUncertain={actions.onUncertain}
        />
      ) : null}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  menuAnchor: { top: 0, right: space[2], width: size.touchTarget },
});
