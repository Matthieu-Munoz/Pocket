// The Home tab (home.md § Android layout; bars spec § Header, Accueil):
// how much can I still spend this month? The header is the month heading
// with the capsule, the sync status at the end of its range line; away from
// the current month the accessory above the dock (_Revenir à décembre_)
// brings it back, as does a second tap on Accueil from the top. Then the
// banner (the 12 words first, sync failed, the month to close, the
// check-in, then the pending transfers), the hero, _Dépenses courantes_, _À
// venir ce mois-ci_ and _Hors plan_, pull to refresh. Add is the dock's.
//
// Figures (local-first, Task RMT1): every month comes from the engine over
// the phone's local store (`homeBundle`), online or not, so a saved expense,
// a validation, a skip or a move changes the hero at once; every write is a
// command (writes.ts), offline too. Before setup, the empty state opens it.

import { PullToRefreshBox, RNHostView } from "@expo/ui/jetpack-compose";
import { fillMaxSize } from "@expo/ui/jetpack-compose/modifiers";
import {
  type BreakdownRow,
  backToNowLabel,
  dueSkippedMessage,
  dueValidatedMessage,
  ERROR_MESSAGES,
  HOME_COPY,
  homeBundle,
  type Id,
  type IsoDate,
  type LocalState,
  type MonthKey,
  monthInputFor,
  movedMessage,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { router } from "expo-router";
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";
import { accountsFrom } from "@/data/accounts-data";
import {
  refreshLocal,
  syncLocalNow,
  useBundle,
  useRelaySync,
} from "@/data/local-store";
import { localController } from "@/data/local-store/device";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { PhraseBanner, usePhraseBanner } from "@/keys";
import { useSessionBanner } from "../account/useSessionBanner";
import { usePendingDone } from "../accounts/usePendingDone";
import { usePendingIgnore } from "../accounts/usePendingIgnore";
import { ACTIVITY_COPY } from "../activity/copy";
import { openPendingTransfers } from "../activity/routes";
import { potLookup } from "../add/pot-payment";
import { useRequestedMonth } from "../ahead/open-month";
import { useBackToNow } from "../bars/chrome";
import { HomeHeader } from "../bars/Headers";
import { closedMonths } from "../bars/month-list";
import { useCheckInBanner } from "../checkin/useCheckInBanner";
import { OverflowMenu } from "../plan/OverflowMenu";
import { monthBounds, rulesOrDefault } from "../plan/plan-data";
import { EmptyState } from "../pocket/EmptyState";
import { useSessionStore } from "../session-store";
import { SETTINGS_COPY } from "../settings/copy";
import { settle } from "../settle";
import { sharedMonth } from "../shared-month";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { IconButton } from "../system/IconButton";
import { PocketHost } from "../system/PocketHost";
import { PocketShape } from "../system/PocketShape";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { HomeBannerRow } from "./HomeChrome";
import { HomeHero } from "./HomeHero";
import { LineRow, SectionTitle, UnplannedRow, UpcomingRow } from "./HomeRows";
import { BreakdownSheet, MoveSheet, ValidateSheet } from "./HomeSheets";
import {
  type BannersDismissed,
  dismissBanner,
  type HeroAction,
  type HomeModel,
  type HomeUpcomingRow,
  heroAction,
  homeBanner,
  homeContext,
  homeModel,
  type MoveTarget,
  NONE_DISMISSED,
  setupPrompt,
} from "./home-model";
import { homeReady } from "./home-ready";
import { relayFailed } from "./relay-status";
import { useStoreData, useTodayBundle } from "./store-data";
import { writes } from "./writes";

const FADE = FadeIn.reduceMotion(ReduceMotion.Never);

export function HomeScreen() {
  const { data, loading, error } = useStoreData();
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
            title={ACTIVITY_COPY.sectionFailed}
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
  const status = useRelaySync();
  const rules = useMemo(
    () => rulesOrDefault(data.rules, today),
    [data.rules, today],
  );
  const bounds = useMemo(
    () => monthBounds(data.rules, today),
    [data.rules, today],
  );
  const [picked, setPicked] = useState<MonthKey | null>(null);
  // A coming month row (Plan, À venir) opens its month here.
  useRequestedMonth(setPicked);
  const month =
    picked && picked >= bounds.first && picked <= bounds.last
      ? picked
      : bounds.current;
  // The month's figures from the store (`homeBundle`), rebuilt after every write.
  const buildMonth = useCallback(
    (state: LocalState, day: IsoDate) =>
      homeBundle(state, { today: day, month }),
    [month],
  );
  const bundle = useTodayBundle(buildMonth);
  const ctx = useMemo(() => homeContext(data, today), [data, today]);
  const model = useMemo<HomeModel | null>(
    () =>
      bundle?.kind === "month" && bundle.info.month === month
        ? homeModel(bundle.summary, ctx)
        : null,
    [bundle, month, ctx],
  );

  // This phone's writes (Add, a validation, a skip, an edit, the check-in…),
  // read with the store's state they changed: the hero rolls on them and
  // cross-fades on a sync.
  const writeKey = String(useBundle(ownWritesOf) ?? 0);

  const [breakdown, setBreakdown] = useState(false);
  const [validating, setValidating] = useState<HomeUpcomingRow | null>(null);
  const [menu, setMenu] = useState<HomeUpcomingRow | null>(null);
  const [moving, setMoving] = useState<MoveTarget | null>(null);
  // The move sheet's month input: built once per change of the store, and
  // only while the sheet is open (F2-8: it was built on every render, 55 ms
  // with 10 000 records).
  const isMoving = moving !== null;
  const buildMoveInput = useCallback(
    (state: LocalState) => (isMoving ? monthInputFor(state, month) : null),
    [isMoving, month],
  );
  const moveInput = useBundle(buildMoveInput);
  const [bannerDismissed, setBannerDismissed] =
    useState<BannersDismissed>(NONE_DISMISSED);
  const { pots } = useMemo(() => accountsFrom(data, true), [data]);

  const failed = relayFailed(status);
  const checkIn = useCheckInBanner(data);
  const shown = homeBanner(data, ctx, {
    failed,
    dismissed: bannerDismissed,
    checkIn,
  });
  const banner = shown?.banner ?? null;
  // The expired session's banner comes after a sync failure (home.md § Banners).
  const sessionBanner = useSessionBanner();
  const phraseBanner = usePhraseBanner();
  const sessionFirst = sessionBanner !== null && banner?.kind !== "syncFailed";
  // One transfer is settled on the banner as on its row (round 2, item 9).
  const pendingDone = usePendingDone();
  const pendingIgnore = usePendingIgnore();
  const bannerRow = shown?.row ?? null;

  const openLine = (lineId: Id | "unplanned") =>
    router.push({
      pathname: "/line/[id]",
      params: { id: lineId, month },
    });
  const openClose = (closeMonth: MonthKey) =>
    router.push({ pathname: "/close/[month]", params: { month: closeMonth } });
  const onHeroAction = (target: HeroAction["target"]) => {
    if (target.kind === "close") openClose(target.month);
    else {
      // Plan's À venir (lane mobile-ahead's segment) from that month.
      sharedMonth.set(target.month);
      router.navigate({ pathname: "/plan", params: { view: "ahead" } });
    }
  };
  const openEditor = (lineId: Id) =>
    router.push({ pathname: "/plan/line/[id]", params: { id: lineId } });
  // Moving money works offline: it is a command on the phone's store.
  const startMove = (target: MoveTarget) => setMoving(target);

  const validate = async (
    row: HomeUpcomingRow,
    r: { amount: number; date: IsoDate; accountId: Id },
  ) => {
    const { transactionId } = await writes.validateDue({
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
        onPress: () => settle(writes.undoValidate(transactionId)),
      },
    });
  };
  const skip = (row: HomeUpcomingRow) => {
    const body = { lineId: row.item.lineId, month: row.item.month };
    settle(writes.skipDue(body), {
      done: ({ previous }) => {
        snackbar.show({
          message: dueSkippedMessage(row.line.name),
          action: {
            label: HOME_COPY.undo,
            onPress: () =>
              settle(writes.undoSkip(body, previous), {
                failed: (e) => snackbar.show({ message: errorMessage(e) }),
              }),
          },
        });
      },
      failed: (e) => snackbar.show({ message: errorMessage(e) }),
    });
  };
  const move = async (target: MoveTarget, from: Id, amount: number) => {
    const answer = await writes.moveMoney({
      month,
      fromLineId: from,
      toLineId: target.lineId,
      amount,
    });
    const name = (id: Id | null) =>
      id === null ? null : (data.lines.find((l) => l.id === id)?.name ?? "");
    snackbar.show({
      message: movedMessage(amount, name(from) ?? "", name(target.lineId)),
      action: {
        label: HOME_COPY.undo,
        onPress: () =>
          settle(writes.undoMove(answer.previous), {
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

  const another = month !== bounds.current;
  const backToNow = () => setPicked(bounds.current);
  useBackToNow(
    "index",
    another ? backToNowLabel(today, rules) : null,
    backToNow,
  );
  const closed = useMemo(() => closedMonths(data.closes), [data.closes]);
  return (
    <View style={styles.root}>
      <Screen
        tab="index"
        onReselectAtTop={
          another
            ? () => {
                haptic("segmentTick");
                backToNow();
              }
            : undefined
        }
        header={
          <HomeHeader
            model={{
              month,
              today,
              rules,
              bounds,
              closed,
              onChange: setPicked,
              sync: data,
            }}
            actions={<SettingsAction />}
          />
        }
      >
        <Refreshable>
          <ScreenScrollView nestedScrollEnabled>
            {/* The 12 words first, and alone (home.md § Banners). */}
            {phraseBanner ? (
              <PhraseBanner />
            ) : sessionBanner && sessionFirst ? (
              <HomeBannerRow
                banner={sessionBanner.banner}
                row={null}
                confirming={false}
                onDone={() => {}}
                onIgnore={() => {}}
                onAction={sessionBanner.onAction}
                onClose={sessionBanner.onClose}
              />
            ) : banner ? (
              <HomeBannerRow
                banner={banner}
                row={bannerRow}
                confirming={
                  bannerRow !== null && pendingDone.confirming.has(bannerRow.id)
                }
                onDone={() => bannerRow && pendingDone.done(bannerRow.id)}
                onIgnore={() => bannerRow && pendingIgnore.ignore(bannerRow)}
                onAction={() =>
                  banner.kind === "pendingTransfers"
                    ? openPendingTransfers()
                    : banner.kind === "monthToClose" && shown?.month
                      ? openClose(shown.month)
                      : banner.kind === "checkIn"
                        ? router.push("/check-in")
                        : settle(syncLocalNow())
                }
                onClose={() => {
                  if (shown) setBannerDismissed((d) => dismissBanner(d, shown));
                }}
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
                onHeroAction={onHeroAction}
                onLine={(id) => openLine(id)}
                onMoveLine={(id, over) =>
                  startMove({ lineId: id, amount: over })
                }
                onUpcoming={(row) => openEditor(row.line.id)}
                onUpcomingMenu={setMenu}
                onValidate={setValidating}
                onUnplanned={() => openLine("unplanned")}
              />
            ) : (
              <HeroSkeleton />
            )}
          </ScreenScrollView>
        </Refreshable>
      </Screen>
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
          pots={potLookup(pots, data.pendingTransfers)}
          onClose={() => setValidating(null)}
          onValidate={(r) => validate(validating, r)}
        />
      ) : null}
      {moving && moveInput ? (
        <MoveSheet
          input={moveInput}
          ctx={ctx}
          target={moving}
          onClose={() => setMoving(null)}
          onMove={(from, amount) => move(moving, from, amount)}
          onUncertain={(message) => {
            refreshLocal().catch(() => {});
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

/** Home's write key, read after each change of the store (stable builder for `useBundle`). */
const ownWritesOf = () => writes.ownWrites();

function errorMessage(e: unknown): string {
  return e instanceof Error && e.message ? e.message : ERROR_MESSAGES.network;
}

function MonthContent({
  model,
  writeKey,
  onDetails,
  onMoveHero,
  onHeroAction,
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
  onHeroAction: (target: HeroAction["target"]) => void;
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
  const heroButton = heroAction(model.kind, model.month);
  return (
    <Animated.View entering={FADE}>
      <View style={styles.heroGap} />
      <HomeHero
        hero={model.hero}
        month={model.month}
        writeKey={writeKey}
        onDetails={onDetails}
        onMove={onMoveHero}
        action={heroButton?.label ?? null}
        onAction={() => heroButton && onHeroAction(heroButton.target)}
        // M1: the same Activity as the line's or Hors plan's row.
        onContributor={(target) =>
          target === "unplanned" ? onUnplanned() : onLine(target)
        }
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
    refreshLocal()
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
        // The store couldn't open: open it again.
        setBusy(true);
        localController()
          .open()
          .catch(() => {})
          .finally(() => setBusy(false));
      }}
    />
  );
}

/** _Réglages_ in Accueil's header (bars spec § Header; settings.md § Entry points). */
function SettingsAction() {
  return (
    <IconButton
      icon="settings"
      label={SETTINGS_COPY.title}
      onPress={() => router.push("/settings")}
    />
  );
}

/** Loading with no cache: the card with a block the figure's size, three rows. */
function HomeSkeleton() {
  return (
    <View>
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
  heroGap: { height: space[2] },
  gap: { height: space[4] },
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
