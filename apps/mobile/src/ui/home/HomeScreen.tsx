// The Home tab (home.md § Android layout; plan 2026-12-09, Tasks MH1–MH2):
// how much can I still spend this month? The month switcher is the top app
// bar's title, with the sync status icon and, away from the current month,
// `today` (_Revenir à ce mois-ci_). Then the banner (sync failed only in
// Phase 3), the hero, _Dépenses courantes_, _À venir ce mois-ci_ and _Hors
// plan_, the Add button, pull to refresh.
//
// Figures (Decisions: the phone's figures): a cached month comes from the
// engine over the phone's data (`useMonthFigures` → `summaryFromInput`),
// online or not, so a queued expense or validation moves the hero at once;
// a past month outside the cache comes from the server, _Disponible en
// ligne_ offline. Before setup, the empty state opens it.

import { PullToRefreshBox, RNHostView } from "@expo/ui/jetpack-compose";
import { fillMaxSize } from "@expo/ui/jetpack-compose/modifiers";
import {
  type BreakdownRow,
  bannerFor,
  dueSkippedMessage,
  dueValidatedMessage,
  ERROR_MESSAGES,
  HOME_COPY,
  type Id,
  type IsoDate,
  type MonthKey,
  movedMessage,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { router } from "expo-router";
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";
import { type LocalData, useLocalData } from "@/data/local";
import { useMonthFigures } from "@/data/month";
import {
  moveMoneyOnline,
  skipDue,
  undoMove,
  undoSkip,
  undoValidate,
  validateDue,
} from "@/data/mutations";
import { refresh, retrySync, useSyncStatus } from "@/data/sync";
import { deviceToday } from "@/data/today";
import { openAdd } from "../activity/routes";
import { OverflowMenu } from "../plan/OverflowMenu";
import { monthBounds, rulesOrDefault } from "../plan/plan-data";
import { useOnline } from "../plan/useOnline";
import { EmptyState } from "../pocket/EmptyState";
import { useSessionStore } from "../session-store";
import { settle } from "../settle";
import { sharedMonth } from "../shared-month";
import { SyncStatusButton } from "../sync/SyncStatusButton";
import { syncCounts } from "../sync/sync-status";
import { AddButton } from "../system/AddButton";
import { type ScrollFold, scrollFold } from "../system/add-button";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { IconButton } from "../system/IconButton";
import { PocketHost } from "../system/PocketHost";
import { PocketShape } from "../system/PocketShape";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { HomeBannerRow, HomeMonthTitle } from "./HomeChrome";
import { HomeHero } from "./HomeHero";
import { LineRow, SectionTitle, UnplannedRow, UpcomingRow } from "./HomeRows";
import { BreakdownSheet, MoveSheet, ValidateSheet } from "./HomeSheets";
import {
  type HomeModel,
  type HomeUpcomingRow,
  homeContext,
  homeModel,
  type MoveTarget,
  setupPrompt,
  summaryFromInput,
} from "./home-model";
import { homeReady } from "./home-ready";
import { localWriteKey } from "./visuals";

const ADD_LABEL = "Ajouter une dépense";
/** Plain tooltip and name of `today` (09-content § Controls). */
const BACK_TO_TODAY = HOME_COPY.backToToday;

const FADE = FadeIn.reduceMotion(ReduceMotion.Never);

export function HomeScreen() {
  const { data, loading, error } = useLocalData();
  const today = deviceToday();
  const [ready, setReady] = useSessionStore(homeReady);
  // Home has something to show (figures, the empty state or an error): the
  // splash may leave.
  const settledScreen = data !== null || (!loading && error !== null);
  useEffect(() => {
    if (settledScreen && !ready) setReady(true);
  }, [settledScreen, ready, setReady]);

  if (!data) {
    return (
      <Screen>
        {loading ? (
          <HomeSkeleton />
        ) : (
          <EmptyState
            icon="cloud_off"
            title={error?.message ?? HOME_COPY.serverDown}
            action={<RetryButton />}
          />
        )}
      </Screen>
    );
  }
  const prompt = setupPrompt(data.settings, data.rules, today);
  if (prompt || data.rules.length === 0) {
    return (
      <Screen>
        <EmptyState
          icon="savings"
          title={HOME_COPY.emptyTitle}
          action={
            <Button
              variant="primary"
              label={prompt?.label ?? HOME_COPY.start}
              onPress={() =>
                router.push(
                  (prompt?.target ?? "/setup/start-day") as `/setup/${string}`,
                )
              }
            />
          }
        />
      </Screen>
    );
  }
  return <HomeMonth data={data} today={today} />;
}

function HomeMonth({ data, today }: { data: LocalData; today: IsoDate }) {
  const snackbar = useSnackbar();
  const online = useOnline();
  const status = useSyncStatus();
  const rules = useMemo(
    () => rulesOrDefault(data.rules, today),
    [data.rules, today],
  );
  const bounds = useMemo(
    () => monthBounds(data.rules, today),
    [data.rules, today],
  );
  const [picked, setPicked] = useState<MonthKey | null>(null);
  const month =
    picked && picked >= bounds.first && picked <= bounds.last
      ? picked
      : bounds.current;
  const figures = useMonthFigures(month);
  const ctx = useMemo(() => homeContext(data, today), [data, today]);
  const model = useMemo<HomeModel | null>(() => {
    const summary = figures.input
      ? summaryFromInput(figures.input, today)
      : figures.summary;
    return summary ? homeModel(summary, ctx) : null;
  }, [figures, today, ctx]);

  // Home's own writes that the queue doesn't show (a skip, a move) also
  // roll the hero.
  const [ownWrites, setOwnWrites] = useState(0);
  const writeKey = `${localWriteKey(data)}#${ownWrites}`;
  const wrote = () => setOwnWrites((n) => n + 1);

  const [breakdown, setBreakdown] = useState(false);
  const [validating, setValidating] = useState<HomeUpcomingRow | null>(null);
  const [menu, setMenu] = useState<HomeUpcomingRow | null>(null);
  const [moving, setMoving] = useState<MoveTarget | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState<number | null>(null);

  const failed = syncCounts(status, data.delivery).failed;
  const banner =
    failed > 0 && bannerDismissed !== failed
      ? bannerFor({
          syncFailed: failed,
          monthToClose: null,
          checkIn: null,
          pendingTransfers: [],
        })
      : null;

  const openLine = (lineId: Id | "unplanned") =>
    router.push({
      pathname: "/line/[id]",
      params: { id: lineId, month },
    });
  const openEditor = (lineId: Id) =>
    router.push({ pathname: "/plan/line/[id]", params: { id: lineId } });
  const startMove = (target: MoveTarget) => {
    if (!online) snackbar.show({ message: HOME_COPY.onlineOnly });
    else setMoving(target);
  };

  const validate = async (
    row: HomeUpcomingRow,
    r: { amount: number; date: IsoDate; accountId: Id },
  ) => {
    const { transactionId } = await validateDue({
      lineId: row.item.lineId,
      month: row.item.month,
      amount: r.amount,
      accountId: r.accountId,
      date: r.date,
    });
    haptic("confirm");
    snackbar.show({
      message: dueValidatedMessage(row.line.name, r.amount),
      action: {
        label: HOME_COPY.undo,
        onPress: () => settle(undoValidate(transactionId)),
      },
    });
  };
  const skip = (row: HomeUpcomingRow) => {
    const body = { lineId: row.item.lineId, month: row.item.month };
    settle(skipDue(body), {
      done: ({ previous }) => {
        wrote();
        snackbar.show({
          message: dueSkippedMessage(row.line.name),
          action: {
            label: HOME_COPY.undo,
            onPress: () =>
              settle(undoSkip(body, previous), {
                done: wrote,
                failed: (e) => snackbar.show({ message: errorMessage(e) }),
              }),
          },
        });
      },
      failed: (e) => snackbar.show({ message: errorMessage(e) }),
    });
  };
  const move = async (target: MoveTarget, from: Id, amount: number) => {
    const answer = await moveMoneyOnline({
      month,
      fromLineId: from,
      toLineId: target.lineId,
      amount,
    });
    wrote();
    const name = (id: Id | null) =>
      id === null ? null : (data.lines.find((l) => l.id === id)?.name ?? "");
    snackbar.show({
      message: movedMessage(amount, name(from) ?? "", name(target.lineId)),
      action: {
        label: HOME_COPY.undo,
        onPress: () =>
          settle(undoMove(answer.previous), {
            done: wrote,
            failed: (e) => snackbar.show({ message: errorMessage(e) }),
          }),
      },
    });
  };

  const onBreakdownRow = (row: BreakdownRow) => {
    sharedMonth.set(month);
    if (row.target === "plan") router.navigate("/plan");
    else if (row.target === "activity") router.navigate("/activity");
  };

  // The extended Add button folds after a scroll down of more than 8dp and
  // extends on any scroll up and at the top (pocket-controls § Add button).
  const fold = useRef<ScrollFold>({ collapsed: false, lastY: 0, anchorY: 0 });
  const [addCollapsed, setAddCollapsed] = useState(false);
  const onScrollY = useCallback((y: number) => {
    fold.current = scrollFold(fold.current, y);
    setAddCollapsed(fold.current.collapsed);
  }, []);

  const another = month !== bounds.current;
  return (
    <View style={styles.root}>
      <Screen
        titleContent={
          <HomeMonthTitle
            month={month}
            today={today}
            rules={rules}
            first={bounds.first}
            last={bounds.last}
            closed={model?.kind === "closed"}
            onChange={setPicked}
          />
        }
        actions={
          <>
            <SyncStatusButton data={data} />
            {another ? (
              <IconButton
                icon="today"
                label={BACK_TO_TODAY}
                onPress={() => {
                  haptic("segmentTick");
                  setPicked(bounds.current);
                }}
              />
            ) : null}
          </>
        }
      >
        <Refreshable>
          <ScreenScrollView
            nestedScrollEnabled
            contentContainerStyle={styles.content}
            onScrollY={onScrollY}
          >
            {banner ? (
              <HomeBannerRow
                banner={banner}
                onAction={() => settle(retrySync())}
                onClose={() => setBannerDismissed(failed)}
              />
            ) : null}
            {model ? (
              <MonthContent
                key={month}
                model={model}
                writeKey={writeKey}
                onDetails={() => model.breakdown && setBreakdown(true)}
                onMoveHero={() =>
                  startMove({ lineId: null, amount: model.hero.shortfall })
                }
                onLine={(id) => openLine(id)}
                onMoveLine={(id, over) =>
                  startMove({ lineId: id, amount: over })
                }
                onUpcoming={(row) => openEditor(row.line.id)}
                onUpcomingMenu={setMenu}
                onValidate={setValidating}
                onUnplanned={() => openLine("unplanned")}
              />
            ) : figures.state === "offline" ? (
              <EmptyState variant="section" title={HOME_COPY.onlineOnly} />
            ) : figures.state === "error" ? (
              <EmptyState variant="section" title={HOME_COPY.serverDown} />
            ) : (
              <HeroSkeleton />
            )}
          </ScreenScrollView>
        </Refreshable>
      </Screen>
      <View
        pointerEvents="box-none"
        style={[styles.dock, { bottom: space[4] + snackbar.height }]}
      >
        <AddButton
          label={ADD_LABEL}
          onPress={openAdd}
          extended
          collapsed={addCollapsed}
        />
      </View>
      {breakdown && model?.breakdown ? (
        <BreakdownSheet
          view={model.breakdown}
          onRow={onBreakdownRow}
          onClose={() => setBreakdown(false)}
        />
      ) : null}
      {validating ? (
        <ValidateSheet
          row={validating}
          ctx={ctx}
          accounts={data.accounts}
          onClose={() => setValidating(null)}
          onValidate={(r) => validate(validating, r)}
        />
      ) : null}
      {moving && figures.input ? (
        <MoveSheet
          input={figures.input}
          ctx={ctx}
          target={moving}
          onClose={() => setMoving(null)}
          onMove={(from, amount) => move(moving, from, amount)}
          onUncertain={(message) => {
            refresh().catch(() => {});
            snackbar.show({ message });
          }}
        />
      ) : null}
      <OverflowMenu
        open={menu !== null}
        onClose={() => setMenu(null)}
        anchor={styles.menuAnchor}
        groups={
          menu
            ? [
                [
                  ...(menu.item.automatic
                    ? []
                    : [
                        {
                          label: HOME_COPY.validate,
                          onPress: () => setValidating(menu),
                        },
                      ]),
                  { label: HOME_COPY.skip, onPress: () => skip(menu) },
                  {
                    label: HOME_COPY.editLine,
                    onPress: () => openEditor(menu.line.id),
                  },
                ],
              ]
            : []
        }
      />
    </View>
  );
}

function errorMessage(e: unknown): string {
  return e instanceof Error && e.message ? e.message : ERROR_MESSAGES.network;
}

function MonthContent({
  model,
  writeKey,
  onDetails,
  onMoveHero,
  onLine,
  onMoveLine,
  onUpcoming,
  onUpcomingMenu,
  onValidate,
  onUnplanned,
}: {
  model: HomeModel;
  writeKey: string;
  onDetails: () => void;
  onMoveHero: () => void;
  onLine: (id: Id) => void;
  onMoveLine: (id: Id, over: number) => void;
  onUpcoming: (row: HomeUpcomingRow) => void;
  onUpcomingMenu: (row: HomeUpcomingRow) => void;
  onValidate: (row: HomeUpcomingRow) => void;
  onUnplanned: () => void;
}) {
  const items: ReactElement[] = [];
  items.push(
    <SectionTitle key="lines-title">{HOME_COPY.sections.lines}</SectionTitle>,
  );
  if (model.noLines) {
    items.push(
      <EmptyState
        key="no-lines"
        variant="section"
        title={HOME_COPY.noLines}
        action={
          <Button
            variant="text"
            label={HOME_COPY.addLine}
            onPress={() =>
              router.push({
                pathname: "/plan/line/[id]",
                params: { id: "new" },
              })
            }
          />
        }
      />,
    );
  }
  for (const row of model.lines) {
    items.push(
      <LineRow
        key={row.line.id}
        row={row}
        onPress={() => onLine(row.line.id)}
        onMove={() =>
          row.view.move !== null && onMoveLine(row.line.id, row.view.move)
        }
      />,
    );
  }
  if (model.showUpcoming) {
    items.push(
      <SectionTitle key="upcoming-title">
        {HOME_COPY.sections.upcoming}
      </SectionTitle>,
    );
    if (model.nothingDue)
      items.push(
        <EmptyState
          key="nothing"
          variant="section"
          title={HOME_COPY.nothingDue}
        />,
      );
    for (const row of model.upcoming) {
      items.push(
        <UpcomingRow
          key={`${row.item.lineId}-${row.item.month}`}
          row={row}
          onPress={() => onUpcoming(row)}
          onLongPress={() => {
            haptic("longPress");
            onUpcomingMenu(row);
          }}
          onValidate={() => onValidate(row)}
        />,
      );
    }
  }
  if (model.unplanned.visible) {
    items.push(<View key="unplanned-gap" style={styles.gap} />);
    items.push(
      <UnplannedRow
        key="unplanned"
        view={model.unplanned}
        onPress={onUnplanned}
      />,
    );
  }
  return (
    <Animated.View entering={FADE}>
      <View style={styles.heroGap} />
      <HomeHero
        hero={model.hero}
        month={model.month}
        writeKey={writeKey}
        onDetails={onDetails}
        onMove={onMoveHero}
        splashTarget={model.kind === "current"}
      />
      {items}
    </Animated.View>
  );
}

/** Pull to refresh around the list (system-components § Pull to refresh). */
function Refreshable({ children }: { children: ReactElement }) {
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    refresh()
      .catch(() => snackbar.show({ message: HOME_COPY.serverDown }))
      .finally(() => setRefreshing(false));
  }, [snackbar]);
  return (
    <PocketHost style={styles.root}>
      <PullToRefreshBox
        isRefreshing={refreshing}
        // Material centres the indicator; expo/ui's default is topStart.
        contentAlignment="topCenter"
        onRefresh={onRefresh}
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

function RetryButton() {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="text"
      label={HOME_COPY.retry}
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

/** Loading with no cache: the card with a block the figure's size, three rows. */
function HomeSkeleton() {
  return (
    <View style={styles.content}>
      <View style={styles.heroGap} />
      <HeroSkeleton />
    </View>
  );
}

function HeroSkeleton() {
  const theme = useTheme();
  const block = withOpacity(theme.pocket.onBrand, 0.12);
  const bar = theme.colors.surfaceContainerHigh;
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants">
      <PocketShape
        tone="brand"
        topRadius={corner.large}
        style={styles.skeletonCard}
      >
        <View style={styles.skeletonContent}>
          <View style={[styles.skeletonFigure, { backgroundColor: block }]} />
        </View>
      </PocketShape>
      {[0, 1, 2].map((i) => (
        <View key={i} style={styles.skeletonRow}>
          <View style={[styles.skeletonAvatar, { backgroundColor: bar }]} />
          <View style={styles.skeletonLines}>
            <View
              style={[
                styles.skeletonLine,
                { backgroundColor: bar, width: "60%" },
              ]}
            />
            <View
              style={[
                styles.skeletonLine,
                { backgroundColor: bar, width: "40%" },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  // Lists end with `space.20`, so the Add button never covers Hors plan.
  content: { paddingBottom: space[20] + space[8] },
  heroGap: { height: space[2] },
  gap: { height: space[4] },
  dock: { position: "absolute", right: space[4] },
  menuAnchor: { top: "40%", right: space[4], width: size.touchTarget },
  skeletonCard: { marginHorizontal: space[4] },
  skeletonContent: {
    alignItems: "center",
    paddingTop: space[6],
    paddingBottom: space[12],
  },
  skeletonFigure: {
    width: 200,
    height: 68,
    borderRadius: corner.small,
    marginTop: space[6],
  },
  skeletonRow: {
    flexDirection: "row",
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    gap: space[4],
  },
  skeletonAvatar: {
    width: size.avatar,
    height: size.avatar,
    borderRadius: corner.full,
  },
  skeletonLines: { flex: 1, gap: space[2], justifyContent: "center" },
  skeletonLine: { height: 12, borderRadius: corner.small },
});
