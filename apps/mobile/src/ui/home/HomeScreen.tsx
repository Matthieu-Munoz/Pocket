// The Home tab (home.md § Phone layout; bars spec § Header, Accueil): how much
// can I still spend this month? The header is the month heading with the
// capsule, the sync status at the end of its range line; away from the
// current month the accessory above the dock (_Revenir à décembre_) brings it
// back, as does a second tap on Accueil from the top. Under it, `HomeContent`:
// what waits and the pocket, the lines, what is still to come, the accounts
// and the pots; pull to refresh. Add and _Tester un achat_ are the dock's.
//
// Figures (local-first, Task RMT1): every month comes from the engine over
// the phone's local store (`homeBundle`, `homeObjects`), online or not, so a
// saved expense, a validation, a skip or a move changes the figure at once;
// every write is a command (use-home-writes.ts), offline too. Before setup,
// one slip on a dry pocket opens it (`HomeBeforeSetup`).

import {
  backToNowLabel,
  type Cents,
  type DiscoverySlip,
  ERROR_MESSAGES,
  HOME_COPY,
  type HomeSlip,
  homeBundle,
  homeObjects,
  type Id,
  type IsoDate,
  type Line,
  type LocalState,
  lineMonthOf,
  type MonthKey,
  restOpens,
  type SlipChoice,
  stackDiscovery,
  type TicketAction,
  transferAmountSheet,
} from "@pocket/shared";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { accountsFrom } from "@/data/accounts-data";
import { refreshLocal, syncLocalNow, useBundle } from "@/data/local-store";
import { localController } from "@/data/local-store/device";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { openAccount, openPot } from "../accounts/routes";
import {
  openAdd,
  openAddOn,
  openAfterClose,
  openTransaction,
} from "../activity/routes";
import { potLookup } from "../add/pot-payment";
import { openProjection, useRequestedMonth } from "../ahead/open-month";
import { useBackToNow } from "../bars/chrome";
import { HomeHeader } from "../bars/Headers";
import { closedMonths } from "../bars/month-list";
import { useCheckInBanner, useMinuteClock } from "../checkin/useCheckInBanner";
import { AmountSheet } from "../close/AmountSheet";
import { useSlipSheet } from "../discover/slip-sheet";
import { useDiscoverySlip } from "../discover/use-discovery-slip";
import type { WaitingSlip } from "../objects/SlipDetail";
import { monthDirection } from "../plan/choreography";
import { OverrideSheet } from "../plan/OverrideSheet";
import { monthBounds, rulesOrDefault } from "../plan/plan-data";
import { MoveSheetHost } from "../pocket/MoveSheet";
import { ValidateSheet } from "../pocket/ValidateSheet";
import { useSessionStore } from "../session-store";
import { SETTINGS_COPY } from "../settings/copy";
import { settle } from "../settle";
import { Arrival } from "../system/Arrive";
import { haptic } from "../system/haptics";
import { IconButton } from "../system/IconButton";
import { Refreshable } from "../system/Refreshable";
import { Screen, ScreenScrollView } from "../system/Screen";
import { SharedAxis } from "../system/SharedAxis";
import { StoreFailed } from "../system/StoreGate";
import { useScreenShown } from "../system/screen-shown";
import { useSnackbar } from "../system/snackbar";
import { AccountMenus } from "./AccountMenus";
import { useMonthBack } from "./back";
import { HomeBeforeSetup } from "./HomeBeforeSetup";
import { type HomeActions, HomeContent, HomeLoading } from "./HomeContent";
import { type HomeSheet, HomeSheets } from "./HomeSheets";
import {
  type HomeUpcomingRow,
  homeContext,
  type MoveTarget,
  setupPrompt,
  upcomingRowFor,
} from "./home-model";
import { homeReady } from "./home-ready";
import { openLineIn, openNewLine, openOperations } from "./line-routes";
import { beforeSetup, homeMonth } from "./purchase";
import { relayFailed } from "./relay-status";
import { useStoreData, useTodayBundle } from "./store-data";
import { useHomeWrites } from "./use-home-writes";
import { useSlips } from "./use-slips";
import { writes } from "./writes";

export function HomeScreen() {
  const { data, loading, error } = useStoreData();
  // The same clock drives the week's slip, the month bounds, the local data
  // and the daily pace, even when midnight brings no store writes.
  const now = useMinuteClock();
  const today = deviceToday();
  const [ready, setReady] = useSessionStore(homeReady);
  // Home has something to show (figures, the empty state or an error): the
  // splash may leave.
  const settledScreen = data !== null || (!loading && error !== null);
  useEffect(() => {
    if (settledScreen && !ready) setReady(true);
  }, [settledScreen, ready, setReady]);
  const prompt = data ? setupPrompt(data.settings) : null;
  const empty = data !== null && (prompt !== null || data.rules.length === 0);
  useEffect(() => {
    beforeSetup.set(empty);
    return () => beforeSetup.set(false);
  }, [empty]);

  if (!data) {
    return <Screen>{loading ? <HomeLoading /> : <StoreFailed />}</Screen>;
  }
  if (empty) {
    return (
      <HomeBeforeSetup
        today={today}
        rules={data.rules}
        begun={prompt?.begun ?? false}
        settings={<SettingsAction />}
        onOpen={() =>
          router.push(
            (prompt?.target ?? "/setup/start-day") as `/setup/${string}`,
          )
        }
      />
    );
  }
  return <HomeMonth data={data} today={today} now={now} />;
}

/** A sheet a slip's button opens: it answers whether the thing was done. */
type Asked<T> = T & { answer: (done: boolean) => void };

function HomeMonth({
  data,
  today,
  now,
}: {
  data: LocalData;
  today: IsoDate;
  now: Date;
}) {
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
  const selectMonth = useCallback(
    (month: MonthKey) => {
      setPicked(month === bounds.current ? null : month);
    },
    [bounds.current],
  );
  useRequestedMonth(selectMonth);
  const month =
    picked && picked >= bounds.first && picked <= bounds.last
      ? picked
      : bounds.current;
  useEffect(() => {
    homeMonth.set(month);
    return () => homeMonth.set(null);
  }, [month]);
  const another = month !== bounds.current;
  const backToNow = useCallback(() => setPicked(null), []);
  useMonthBack(another ? backToNow : null);
  useBackToNow(
    "index",
    another ? backToNowLabel(today, rules) : null,
    backToNow,
  );
  const closed = useMemo(() => closedMonths(data.closes), [data.closes]);
  return (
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
            onChange: selectMonth,
            sync: data,
          }}
          actions={<SettingsAction />}
        />
      }
    >
      <HomeBody data={data} today={today} now={now} month={month} />
    </Screen>
  );
}

/** The month under the header, from the store, and what it opens. */
function HomeBody({
  data,
  today,
  now,
  month,
}: {
  data: LocalData;
  today: IsoDate;
  now: Date;
  month: MonthKey;
}) {
  // Rebuilt after every write, and when the week's review comes or goes:
  // the minutes in between change nothing.
  const review = useCheckInBanner(data, now)?.week ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `review` stands for `now`
  const clock = useMemo(() => now.toISOString(), [review, today]);
  const build = useCallback(
    (state: LocalState, day: IsoDate) => {
      const home = homeBundle(state, { today: day, month, now: clock });
      if (home.kind !== "month") return null;
      const { forecast } = home.summary.figures;
      return { home, objects: homeObjects(state, home, forecast) };
    },
    [month, clock],
  );
  const bundle = useTodayBundle(build);
  // This phone's writes (Add, a validation, a skip, an edit, the check-in…),
  // read with the store's state they changed: the figure rolls on them and
  // cross-fades on a sync.
  const writeKey = String(useBundle(ownWritesOf) ?? 0);
  const splash = useUnderSplash();
  const shown = bundle?.home.info.month === month ? bundle : null;
  return (
    <Arrival ready={shown !== null && !splash}>
      {shown ? (
        <HomeShown
          {...shown}
          data={data}
          today={today}
          month={month}
          writeKey={writeKey}
        />
      ) : (
        <HomeLoading />
      )}
    </Arrival>
  );
}

/**
 * Whether the launch is still what Home shows: its content came under the
 * splash, which shrinks into the pocket and measures it, so it must be at
 * its place. Home arrives from the next time its tab is chosen.
 */
function useUnderSplash(): boolean {
  const [ready] = useSessionStore(homeReady);
  const { chosen } = useScreenShown();
  const [under, setUnder] = useState(!ready);
  if (under && !chosen) setUnder(false);
  return under;
}

type Built = {
  home: Extract<ReturnType<typeof homeBundle>, { kind: "month" }>;
  objects: ReturnType<typeof homeObjects>;
};

function HomeShown({
  home,
  objects,
  data,
  today,
  month,
  writeKey,
}: Built & {
  data: LocalData;
  today: IsoDate;
  month: MonthKey;
  writeKey: string;
}) {
  const snackbar = useSnackbar();
  const write = useHomeWrites(data);
  const ctx = useMemo(() => homeContext(data, today), [data, today]);
  const { pots } = useMemo(() => accountsFrom(data, true), [data]);
  const { slips: waiting, see, later } = useSlips(objects.slips, today);
  // Behind everything there is to do, and this month only.
  const discovery = useDiscoverySlip({
    screen: "home",
    waiting: waiting.all,
    off: home.monthKind !== "current",
  });
  const slips = useMemo(
    () => stackDiscovery(waiting.all, discovery).stack,
    [waiting, discovery],
  );
  const review = useSlipSheet();
  const [sheet, setSheet] = useState<HomeSheet | null>(null);
  const [validating, setValidating] = useState<Asked<{
    row: HomeUpcomingRow;
  }> | null>(null);
  const [moving, setMoving] = useState<Asked<{
    target: MoveTarget;
    month: MonthKey;
  }> | null>(null);

  /** _Changer pour ce mois seulement_, on an automatic payment. */
  const [monthOnly, setMonthOnly] = useState<{
    line: Line;
    month: MonthKey;
  } | null>(null);
  /** _Autre montant_ on a transfer to make, as it was when it was asked. */
  const [correcting, setCorrecting] = useState<{
    id: Id;
    amount: Cents;
    slip: HomeSlip;
  } | null>(null);

  // Whether the sheet open now saved what it was for.
  const saved = useRef(false);

  const failed = (e: unknown) =>
    snackbar.show({
      message:
        e instanceof Error && e.message ? e.message : ERROR_MESSAGES.network,
    });

  /** Opens _Montant de la facture_; resolves once it has left. */
  const askValidate = (lineId: Id, dueMonth: MonthKey) =>
    new Promise<boolean>((answer) => {
      const item = home.summary.due.find(
        (d) => d.lineId === lineId && d.month === dueMonth,
      );
      const row = item && upcomingRowFor(item, ctx, month);
      if (!row) return answer(false);
      saved.current = false;
      setValidating({ row, answer });
    });
  const askMove = (target: MoveTarget, targetMonth: MonthKey) =>
    new Promise<boolean>((answer) => {
      saved.current = false;
      setMoving({ target, month: targetMonth, answer });
    });

  const onSlip = async (slip: WaitingSlip): Promise<boolean> => {
    const { action } = slip;
    switch (action.kind) {
      // _Noter_: the slip goes with the first expense.
      case "discovery":
        openAdd();
        return false;
      case "words":
        router.push("/phrase");
        return false;
      case "retry": {
        await syncLocalNow();
        if (relayFailed(localController().getSyncStatus()) > 0) {
          haptic("reject");
          throw new Error(ERROR_MESSAGES.network);
        }
        return true;
      }
      case "signIn":
        router.push("/sign-in");
        return false;
      case "restart":
        router.push("/setup/already");
        return false;
      case "cover":
        return askMove({ lineId: null, amount: action.amount }, month);
      case "validate":
        return askValidate(action.lineId, action.month);
      case "note":
        openAddOn({ line: action.lineId });
        return false;
      case "tip":
        see(action.tip);
        return true;
      case "close":
        openClose(action.month);
        return false;
      case "renewal":
        router.navigate({
          pathname: "/plan",
          params: { view: "subscriptions", open: action.lineId },
        });
        return false;
      case "checkIn":
        router.push("/check-in");
        return false;
      case "transfer":
        await write.transferDone(action.id);
        return true;
    }
  };
  const onSlipChoice = async (
    slip: WaitingSlip,
    choice: SlipChoice,
  ): Promise<boolean> => {
    const { action } = slip;
    if (choice.kind === "later") {
      const undo = later(slip.id, choice.forGood === true);
      snackbar.show({
        message: choice.label,
        action: { label: HOME_COPY.undo, onPress: undo },
      });
      return true;
    }
    if (choice.kind === "amount" && action.kind === "transfer") {
      const { id } = action;
      const to = data.pendingTransfers.find((t) => t.id === id);
      if (to) setCorrecting({ id, amount: to.amount, slip: slip as HomeSlip });
      return false;
    }
    if (choice.kind === "ignore" && action.kind === "transfer") {
      await write.transferIgnore(action.id, today);
      return true;
    }
    if (action.kind === "note") {
      if (choice.kind === "move")
        await write.postpone(action.lineId, action.month);
      else await write.skipUndated(action.lineId, action.month);
      return true;
    }
    if (action.kind !== "validate") return false;
    if (choice.kind === "edit") {
      openLineIn(action.month, action.lineId);
      return false;
    }
    await write.skip(action.lineId, action.month);
    return true;
  };
  const onTicketChoice: HomeActions["onTicketChoice"] = (
    { lineId, month: dueMonth },
    { kind }: TicketAction,
  ) => {
    if (kind === "validate") void askValidate(lineId, dueMonth);
    else if (kind === "thisMonth") {
      const line = data.lines.find((l) => l.id === lineId);
      if (line) setMonthOnly({ line, month: dueMonth });
    } else if (kind === "edit") openLineIn(dueMonth, lineId);
    else settle(write.skip(lineId, dueMonth), { failed });
  };

  const onSlipMore = (slip: WaitingSlip) => {
    if (slip.key === "discovery") return review.more(slip as DiscoverySlip);
    setSheet(
      slip.more?.opens === "unsent"
        ? { kind: "unsent" }
        : { kind: "slip", id: slip.id },
    );
  };

  /** A line shows in its account's own month. */
  const monthOf = (lineId: Id) =>
    home.summary.lines.find((l) => l.lineId === lineId)?.month ?? month;

  const actions: HomeActions = {
    onSlip,
    onSlipChoice,
    onSlipMore,
    onAllSlips: () => setSheet({ kind: "toDo" }),
    onFigure: () => {
      if (objects.figure.opens === "close") openClose(month);
      else setSheet({ kind: "rest" });
    },
    onLateChange: () => openAfterClose({ month }),
    onPace: () => setSheet({ kind: "pace" }),
    onAccount: (id) => setSheet({ kind: "account", id }),
    onBar: (bar, action) => {
      const lineMonth = monthOf(bar.id);
      if (action.kind === "cover")
        void askMove({ lineId: bar.id, amount: action.amount }, lineMonth);
      else if (action.kind === "add") openAddOn({ line: bar.id });
      else if (action.kind === "postpone")
        settle(write.postpone(bar.id, lineMonth), { failed });
      else if (action.kind === "skip")
        settle(write.skipUndated(bar.id, lineMonth), { failed });
      else openOperations(bar.id, lineMonth);
    },
    onUnplanned: () => openOperations("unplanned", month),
    onUnplannedRow: openTransaction,
    onAddLine: () => openNewLine(month),
    onTicket: (ticket) => setSheet({ kind: "ticket", id: ticket.id }),
    onTicketChoice,
    onAhead: () => openProjection(),
    onPot: openPot,
    onAllPots: () => router.navigate("/accounts"),
  };

  return (
    <View style={styles.root}>
      <Refreshable>
        <ScreenScrollView nestedScrollEnabled>
          <SharedAxis at={month} direction={monthDirection}>
            <AccountMenus>
              <HomeContent
                kind={home.monthKind}
                month={month}
                objects={objects}
                slips={slips}
                writeKey={writeKey}
                actions={actions}
              />
            </AccountMenus>
          </SharedAxis>
        </ScreenScrollView>
      </Refreshable>
      <HomeSheets
        sheet={sheet}
        objects={objects}
        breakdown={home.breakdown}
        slips={slips.all}
        end={home.info.range.end}
        onClose={() => setSheet(null)}
        onRestDetail={(detail) => {
          const opens = restOpens(detail);
          if (opens?.kind === "transaction") openTransaction(opens.id);
          else if (opens) openOperations(opens.id, monthOf(opens.id));
        }}
        onOperations={openAccount}
        onTicket={actions.onTicket}
        onTicketChoice={onTicketChoice}
        onSlip={onSlip}
        onSlipMore={onSlipMore}
        onSlipChoice={(slip, choice) =>
          settle(onSlipChoice(slip, choice), { failed })
        }
      />
      {review.sheet}
      {validating ? (
        <ValidateSheet
          row={validating.row}
          ctx={ctx}
          accounts={data.accounts}
          pots={potLookup(pots, data.pendingTransfers)}
          onClose={() => {
            setValidating(null);
            validating.answer(saved.current);
          }}
          onValidate={async (r) => {
            await write.validate(validating.row.item, r);
            saved.current = true;
          }}
        />
      ) : null}
      {correcting ? (
        <AmountSheet
          {...transferAmountSheet(correcting.slip, correcting.amount)}
          start={correcting.amount}
          onDone={(amount) => write.transferAmount(correcting.id, amount)}
          onClose={() => setCorrecting(null)}
        />
      ) : null}
      {monthOnly ? (
        <OverrideSheet
          fixed
          line={monthOnly.line}
          month={monthOnly.month}
          current={lineMonthOf(monthOnly.line, today, ctx)}
          onSave={(of, amount) =>
            write.monthAmount({ lineId: monthOnly.line.id, month: of }, amount)
          }
          onClose={() => setMonthOnly(null)}
        />
      ) : null}
      {moving ? (
        <MoveSheetHost
          month={moving.month}
          ctx={ctx}
          target={moving.target}
          onClose={() => {
            setMoving(null);
            moving.answer(saved.current);
          }}
          onMove={async (sent) => {
            await write.move(
              { lineId: moving.target.lineId, month: moving.month },
              sent,
            );
            saved.current = true;
          }}
          onUncertain={(message) => {
            refreshLocal().catch(() => {});
            snackbar.show({ message });
          }}
        />
      ) : null}
    </View>
  );
}

const openClose = (month: MonthKey) =>
  router.push({ pathname: "/close/[month]", params: { month } });

/** Home's write key, read after each change of the store (stable builder for `useBundle`). */
const ownWritesOf = () => writes.ownWrites();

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

const styles = StyleSheet.create({
  root: { flex: 1 },
});
