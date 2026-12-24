// `/check-in` on Android as locked (D14; cloture-point lock › Point de la
// semaine; weekly-check-in.md § As locked): Clôture's page for the week.
// The questions are tall slips standing over the pocket, by their name: one
// per purchase outside the plan (the everyday lines as tiles, _Laisser hors
// plan_ remembered), then the bank balance (_Oui_, _Non, corriger_, _Plus
// tard_). An answer is written, then its slip falls into the pocket; the
// last one (or _Plus tard_) finishes the week: no _Terminer_
// (`useWeekDone`: written as the page is left or the app put away, and the
// answer's _Annuler_ goes with it). The pocket
// is _Dépensé cette semaine_ with a column a day, then _Reste à dépenser_
// and the amount per day, which count to the engine's new figures as a
// purchase gets its line. Under it: the day read's purchases, _Budget de la
// semaine_ and _La semaine prochaine_; a purchase opens its operation, a line
// its operations, a ticket its line. × while open; once done, a back arrow
// and _Fait dimanche à 19:05_. Everything reads the local store
// (`pointBundle`), offline as online. The week is fixed when the page opens.
//
// Motion: `check-in.chip.assign-a-line-to-an-unplanned-transaction` (the
// figures count, `Counted`), `close.step.continue-or-return-through-the-review`
// (`TallSlips`, `useLift`), `check-in.finish.terminer-the-weekly-review`
// (`ClosingStroke` and CONFIRM on the last answer). A day's purchases open
// under the pocket. Reduced: the slips at once, the rest fades.

import {
  type Cents,
  CHECKIN_COPY,
  capitalize,
  formatMoney,
  type Id,
  type IsoDate,
  isoWeekday,
  type LocalState,
  type MonthKey,
  monthName,
  POINT_COPY as P,
  type PointBundle,
  type PointSlip,
  parseIsoDate,
  pointBundle,
  spokenMoney,
  ticketsView,
  weekDayName,
  weekLineMonth,
} from "@pocket/shared";
import { corner, space } from "@pocket/tokens";
import { router, useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import type { HostInstance } from "react-native";
import { StyleSheet, View } from "react-native";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { openTransaction } from "../activity/routes";
import { useDelete } from "../activity/useDelete";
import { openProjection } from "../ahead/open-month";
import { AmountSheet } from "../close/AmountSheet";
import { SlipAmount, SlipAnswers } from "../close/CloseParts";
import {
  BarTitle,
  ClosingStroke,
  SlipQuestion,
  SlipsPlace,
  TallSlips,
  useLift,
} from "../close/PocketSlips";
import { openLineIn, openNewLine, openOperations } from "../home/line-routes";
import { useStoreData, useTodayStore } from "../home/store-data";
import { writes } from "../home/writes";
import { focusOn } from "../objects/focus";
import { Pocket } from "../objects/Pocket";
import { SpendingBar } from "../objects/SpendingBar";
import { noteSaved, takeSaved } from "../plan/board-data";
import { writeErrorMessage } from "../plan/useOnline";
import { settle } from "../settle";
import { Arrival, Arrive } from "../system/Arrive";
import { haptic } from "../system/haptics";
import { Reveal } from "../system/Reveal";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { Screen, ScreenScrollView } from "../system/Screen";
import { StoreFailed } from "../system/StoreGate";
import { useSnackbar } from "../system/snackbar";
import { useReducedMotion } from "../system/useReducedMotion";
import {
  DayPurchases,
  KeepButton,
  LineTiles,
  MonthEnded,
  NextWeek,
  Section,
  WeekPocketPage,
} from "./CheckInParts";
import { clockOn, monthEndedIn, reviewDay } from "./checkin-model";
import {
  dayColumns,
  pointChipViews,
  pointHeader,
  pointSlipName,
  purchaseName,
  purchaseView,
  weekBudgetBars,
  willRemain,
} from "./point-page";
import { useWeekDone } from "./useWeekDone";

/** Back to where the check-in was opened (Home when it was the first screen). */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

const slipKey = (s: PointSlip) =>
  s.kind === "purchase" ? s.transaction.id : `balance-${s.accountId}`;

/** The line last saved in Plan's form, left there for Plan to outline. */
function lastSaved(): string | null {
  const id = takeSaved();
  if (id !== null) noteSaved(id);
  return id;
}

export function CheckInScreen({ week }: { week?: string }) {
  const { data } = useStoreData();
  const today = deviceToday();
  // The week is chosen once, when the data is first there.
  const day = useRef<IsoDate | null>(null);
  if (data && day.current === null) day.current = reviewDay(week, data, today);
  const fixed = day.current;
  const build = useCallback(
    (state: LocalState, t: IsoDate) =>
      fixed === null ? null : pointBundle(state, { today: t, week: fixed }),
    [fixed],
  );
  const { data: bundle, failed } = useTodayStore(build);
  if (failed)
    return (
      <Screen onBack={leave} navIcon="close" title={P.title}>
        <StoreFailed />
      </Screen>
    );
  if (!data || fixed === null || !bundle)
    return (
      <Screen onBack={leave} navIcon="close" title={P.title}>
        <View />
      </Screen>
    );
  return <PointPage bundle={bundle} data={data} day={fixed} />;
}

export function PointPage({
  bundle,
  data,
  day,
}: {
  bundle: NonNullable<PointBundle>;
  data: LocalData;
  day: IsoDate;
}) {
  const reduced = useReducedMotion();
  const snackbar = useSnackbar();
  const { review } = bundle;
  const failed = (e: unknown) =>
    snackbar.show({ message: writeErrorMessage(e) });

  // ---- what is left to answer ----
  // The balance answered here: the store doesn't say it, a purchase it does.
  const [checked, setChecked] = useState<string | null>(null);
  const live = bundle.slips.filter((s) => slipKey(s) !== checked);
  // Something was answered, or opened to be: never done on arrival.
  const [touched, setTouched] = useState(false);
  const pending = touched && live.length === 0 && !bundle.done;
  const undoing = useRef(0);
  const { settleWeek, written, lastAnswered } = useWeekDone(
    pending,
    undoing,
    () => writes.markCheckInDone(day),
    failed,
  );
  const [finishedAt, setFinishedAt] = useState<string | null>(null);
  useEffect(() => {
    setFinishedAt(
      pending ? clockOn(deviceToday(), new Date()).toISOString() : null,
    );
  }, [pending]);
  const header = pointHeader(review.week, review.doneAt ?? finishedAt);
  const goBack = () => {
    settleWeek();
    leave();
  };
  /** An answer's snackbar; its question is back once `undo` is saved. */
  const answered = (message: string, undo: () => Promise<unknown>) =>
    snackbar.show({
      message,
      action: {
        label: CHECKIN_COPY.undo,
        onPress: () => {
          // Pressed as it faded out: a done week asks nothing again.
          if (written.current) return;
          undoing.current += 1;
          settle(undo(), {
            done: () => setStroke(false),
            failed,
            always: () => {
              undoing.current -= 1;
            },
          });
        },
      },
    });

  // ---- the slips and their drop ----
  const [held, setHeld] = useState<PointSlip[] | null>(null);
  const [dropping, setDropping] = useState(false);
  const [landing, setLanding] = useState(false);
  const [arriving, setArriving] = useState<string | null>(null);
  const [stroke, setStroke] = useState(false);
  const busy = useRef(false);
  const question = useRef<HostInstance | null>(null);
  const lift = useLift(reduced);
  const shown = held ?? live;
  const front = shown[0];
  if (landing) {
    setLanding(false);
    setArriving(live[0] ? slipKey(live[0]) : null);
  }
  useEffect(() => {
    if (arriving !== null) focusOn(() => question.current);
  }, [arriving]);

  /**
   * Writes the answer; saved, the slip goes in, and the last one finishes
   * the week. Rejected: it stays.
   */
  const answer = (write: () => Promise<void>) => {
    if (busy.current || !front) return;
    busy.current = true;
    setHeld(shown);
    setArriving(null);
    write()
      .then(() => {
        setTouched(true);
        if (front.kind === "balance") setChecked(slipKey(front));
        if (shown.length === 1) {
          lastAnswered();
          haptic("confirm");
          setStroke(!reduced);
        }
        setDropping(true);
      })
      .catch((e) => {
        haptic("reject");
        busy.current = false;
        setHeld(null);
        failed(e);
      });
  };
  const dropped = () => {
    lift.arm();
    setDropping(false);
    setHeld(null);
    setLanding(true);
    busy.current = false;
  };

  // ---- a purchase ----
  const lineName = (id: Id) => data.lines.find((l) => l.id === id)?.name ?? "";
  const file = (txId: Id, name: string, lineId: Id) =>
    answer(async () => {
      const { previous } = await writes.assignLine(txId, lineId);
      answered(P.filed(name, lineName(lineId)), () =>
        writes.undoAssign(txId, previous),
      );
    });
  const keep = (txId: Id, name: string) =>
    answer(async () => {
      await writes.keepUnplanned(txId);
      answered(P.kept(name), () => writes.unkeepUnplanned(txId));
    });
  /** Filed or deleted from its operation, the last question finishes the week. */
  const touchPurchase = () => {
    if (live.length > 0) setTouched(true);
  };
  /** Its operation, where its line, its name or its amount is put right. */
  const openPurchase = (txId: Id) => {
    touchPurchase();
    openTransaction(txId);
  };
  const remove = useDelete();
  const deletePurchase = (txId: Id) => {
    const tx = data.transactions.find((t) => t.id === txId);
    if (tx) remove(tx);
  };

  // _Nouvelle ligne_: the purchase goes in the line made, once its form has
  // left. Closed without saving, or made for another kind or month (not one
  // of the purchase's lines), the question simply stays.
  const focused = useIsFocused();
  const making = useRef<{
    txId: Id;
    before: string | null;
    covered: boolean;
  } | null>(null);
  const newLine = (txId: Id, month: MonthKey) => {
    making.current = { txId, before: lastSaved(), covered: false };
    openNewLine(month, "spending");
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: on leaving and coming back only
  useEffect(() => {
    const made = making.current;
    if (!made) return;
    if (!focused) {
      made.covered = true;
      return;
    }
    if (!made.covered) return;
    making.current = null;
    const id = lastSaved();
    if (id === made.before || front?.kind !== "purchase") return;
    const { transaction, chips } = front;
    const chip = chips.find((c) => c.lineId === id);
    if (transaction.id === made.txId && chip)
      file(transaction.id, purchaseName(transaction), chip.lineId);
  }, [focused]);

  // ---- the balance ----
  const [fixing, setFixing] = useState<{
    accountId: Id;
    balance: Cents;
  } | null>(null);
  const checkBalance = (accountId: Id, balance: Cents, typed: Cents) =>
    answer(async () => {
      const { transactionId } = await writes.correctBalance(accountId, typed);
      const gap = typed - balance;
      if (transactionId !== null && gap !== 0)
        answered(P.corrected(formatMoney(Math.abs(gap))), async () => {
          await writes.deleteTransaction(transactionId);
          setChecked(null);
        });
      // Nothing to take back in the store: it is only asked again.
      else answered(P.checked, async () => setChecked(null));
    });

  // ---- the pocket ----
  const [read, setRead] = useState<number | null>(null);
  const columns = dayColumns(bundle.days, read);
  const readDay = read === null ? null : bundle.days[read];
  const asked = new Set(
    live.flatMap((s) => (s.kind === "purchase" ? [s.transaction.id] : [])),
  );
  const dayRows = readDay
    ? readDay.transactionIds.flatMap((id) => {
        const t = data.transactions.find((x) => x.id === id);
        if (!t) return [];
        return [
          {
            id: t.id,
            name: purchaseName(t),
            tag:
              t.lineId !== null
                ? lineName(t.lineId)
                : asked.has(t.id)
                  ? P.toSortTag
                  : P.unplannedTag,
            amount: t.amount,
          },
        ];
      })
    : [];

  // ---- under it ----
  const ended = monthEndedIn(review.week, data, deviceToday());
  const bars = weekBudgetBars(review.weeklyLines, data.lines, data.groups);
  const [openBar, setOpenBar] = useState<string | null>(null);
  const openBarOperations = (id: Id) => {
    const line = data.lines.find((l) => l.id === id);
    if (line)
      openOperations(id, weekLineMonth(line, review.week, deviceToday(), data));
  };
  const tickets = ticketsView({
    due: review.dueNextWeek,
    today: review.week.end,
    monthEnd: review.monthReminder.monthEnd,
    lines: data.lines,
    groups: data.groups,
    accounts: data.accounts,
    defaultAccountId: data.settings?.defaultAccountId ?? null,
    pots: data.pots,
  });
  const remain = review.balanceCheck
    ? willRemain(review.balanceCheck.balance, review.dueNextWeek)
    : null;

  // The front slip's question and answers.
  const frontBody = (() => {
    if (!front) return null;
    if (front.kind === "purchase") {
      const tx = front.transaction;
      const cash =
        data.accounts.find((a) => a.id === tx.accountId)?.kind === "cash";
      const view = purchaseView(tx, cash);
      return (
        <>
          <RingPressable
            ref={question}
            ring={{ radius: corner.small }}
            accessibilityRole="button"
            accessibilityLabel={`${view.title}, ${view.spoken}, ${view.sub}`}
            onPress={() => openPurchase(tx.id)}
          >
            <SlipQuestion
              title={view.title}
              sub={view.sub}
              aside={<SlipAmount cents={tx.amount} planned={false} />}
            />
          </RingPressable>
          <LineTiles
            chips={pointChipViews(front.chips, data.lines, data.groups)}
            onPick={(c) => file(tx.id, view.title, c.lineId)}
            onNew={() => newLine(tx.id, front.month)}
          />
          <KeepButton onPress={() => keep(tx.id, view.title)} />
        </>
      );
    }
    const { accountId, balance } = front;
    return (
      <>
        <SlipQuestion
          title={P.balanceTitle}
          sub={P.balanceSub}
          titleRef={question}
        />
        <SlipAmount cents={balance} planned={false} />
        <SlipAnswers
          primary={{
            label: P.yes,
            onPress: () => checkBalance(accountId, balance, balance),
          }}
          second={{
            label: P.fix,
            onPress: () => setFixing({ accountId, balance }),
          }}
          third={{
            label: P.later,
            onPress: () => answer(async () => {}),
          }}
        />
      </>
    );
  })();

  const done = (bundle.done || pending) && held === null;
  return (
    <View style={styles.root}>
      <Screen
        onBack={goBack}
        navIcon={done ? "back" : "close"}
        titleContent={<BarTitle {...header} testID="point-title" />}
      >
        <ScreenScrollView contentContainerStyle={styles.content}>
          <Arrival>
            <Arrive index={0}>
              <SlipsPlace lift={lift}>
                {shown.length > 0 ? (
                  <TallSlips
                    slips={shown.map((s) => ({
                      key: slipKey(s),
                      name: pointSlipName(s),
                    }))}
                    front={frontBody}
                    dropping={dropping}
                    onDropped={dropped}
                    arriving={arriving}
                    reduced={reduced}
                    testID="point-slips"
                  />
                ) : done ? (
                  <ClosingStroke animate={stroke} />
                ) : null}
              </SlipsPlace>
            </Arrive>
            <View style={styles.below}>
              <Arrive index={0}>
                <Pocket
                  month="current"
                  pages={[
                    {
                      key: "week",
                      name: P.title,
                      content: (
                        <WeekPocketPage
                          view={columns}
                          forecast={bundle.forecast}
                          perDay={bundle.perDay}
                          read={setRead}
                        />
                      ),
                    },
                  ]}
                />
              </Arrive>
              <Reveal open={ended !== null} gap={space[5]}>
                {ended ? (
                  <MonthEnded
                    text={ended.text}
                    action={ended.action}
                    onPress={() =>
                      router.push({
                        pathname: "/close/[month]",
                        params: { month: ended.month },
                      })
                    }
                  />
                ) : null}
              </Reveal>
              <Reveal
                open={readDay !== null && readDay !== undefined}
                gap={space[5]}
              >
                {readDay ? (
                  <Section
                    title={P.dayTitle(
                      capitalize(weekDayName(isoWeekday(readDay.date))),
                      parseIsoDate(readDay.date)[2],
                      monthName(parseIsoDate(readDay.date)[1], "long"),
                    )}
                  >
                    <DayPurchases
                      day={readDay.date}
                      rows={dayRows}
                      onOpen={openPurchase}
                      onMenu={touchPurchase}
                      onDelete={deletePurchase}
                    />
                  </Section>
                ) : null}
              </Reveal>
              {bars.length > 0 ? (
                <Arrive index={1}>
                  <Section title={P.weekBudget}>
                    <View>
                      <RowMotion scope="week">
                        {bars.map((bar) => (
                          <SpendingBar
                            key={bar.id}
                            view={bar}
                            open={openBar === bar.id}
                            onToggle={() =>
                              setOpenBar((o) => (o === bar.id ? null : bar.id))
                            }
                            onAction={() => openBarOperations(bar.id)}
                          />
                        ))}
                      </RowMotion>
                    </View>
                  </Section>
                </Arrive>
              ) : null}
              <Arrive index={bars.length > 0 ? 2 : 1}>
                <Section title={P.nextWeek}>
                  <NextWeek
                    view={tickets}
                    remain={remain}
                    onTicket={(t) => openLineIn(t.month, t.lineId)}
                    onAll={() => openProjection()}
                  />
                </Section>
              </Arrive>
            </View>
          </Arrival>
        </ScreenScrollView>
      </Screen>
      {fixing ? (
        <AmountSheet
          title={P.fixTitle}
          label={P.fixTitle}
          note={{
            text: P.inPocket(formatMoney(fixing.balance)),
            spoken: P.inPocket(spokenMoney(fixing.balance)),
          }}
          start={fixing.balance}
          hint={(c) =>
            c === null || c === fixing.balance
              ? P.same
              : P.diffPocket(
                  formatMoney(Math.abs(c - fixing.balance)),
                  c < fixing.balance,
                )
          }
          button={P.fixButton}
          sign="any"
          onDone={async (c) =>
            checkBalance(fixing.accountId, fixing.balance, c)
          }
          onClose={() => setFixing(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: space[4], paddingBottom: space[10] },
  below: { gap: space[5] },
});
