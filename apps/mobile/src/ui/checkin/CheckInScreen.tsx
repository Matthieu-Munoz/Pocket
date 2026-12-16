// `/check-in` on Android (weekly-check-in.md § Android layout; Phase 6 plan,
// Task MCI1): one scrolling page pushed over where it was opened, with four
// short sections (_Cette semaine_, _Hors plan à ranger_, _La semaine
// prochaine_, the default account's balance) and _Terminer_ pinned under it.
// Everything reads the phone's local store, offline as online
// (`localWeekReview`). A chip gives the expense its line at once (a command,
// `assignLine`), the row says _Rangée dans Courses_ with _Annuler_ for 2 s,
// then collapses on the standard spring. The balance step and _Terminer_
// are commands too, offline as online (local-first, Task RMT1). The week is
// fixed when the page opens: `?week=` (any day of it), else the week
// `checkInWeek` picks, so marking it done doesn't swap the page under it.
import {
  CHECKIN_COPY as C,
  type Cents,
  checkInAssigned,
  correctedMessage,
  type Group,
  type Id,
  type IsoDate,
  type LikelyLine,
  type Line,
  lineMonthOf,
  type MonthKey,
  type Transaction,
  type TransactionUpsert,
} from "@pocket/shared";
import { motion, space } from "@pocket/tokens";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";
import Animated, {
  FadeOut,
  LinearTransition,
  ReduceMotion,
} from "react-native-reanimated";
import { localWeekReview } from "@/data/checkin";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { correctWriteMessage } from "../accounts/sheets-model";
import { openTransaction } from "../activity/routes";
import { LinePickerSheet } from "../add/sheets";
import { useStoreData } from "../home/store-data";
import { writes } from "../home/writes";
import { springLayout } from "../motion";
import { LineRow, SectionTitle, UpcomingRow } from "../pocket/BudgetRows";
import { settle } from "../settle";
import { BottomBar } from "../system/BottomBar";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useReducedMotion } from "../system/useReducedMotion";
import {
  BalanceSection,
  CheckInBarTitle,
  CheckInSkeleton,
  MonthLine,
  Note,
  UnplannedItem,
  WeekTotal,
} from "./CheckInParts";
import {
  type BalanceStep,
  balanceStep,
  type CheckInView,
  checkInView,
  chipLines,
  otherLineSections,
  reviewDay,
  type UnplannedRowView,
  unplannedRow,
  withHeld,
} from "./checkin-model";

/** The inline _Annuler_ after a chip, before the row collapses (weekly-check-in.md § Interactions). */
export const ASSIGNED_UNDO_MS = 2000;

/** An assigned row leaving, and the rows under it closing the gap: the standard spring. */
const ROW_OUT = springLayout(FadeOut, motion.standard.effectsDefault);
const ROWS_MOVE = springLayout(
  LinearTransition,
  motion.standard.spatialDefault,
);
/** Reduced motion: the fade alone, which runs whatever the system setting. */
const ROW_OUT_REDUCED = springLayout(
  FadeOut,
  motion.standard.effectsDefault,
).reduceMotion(ReduceMotion.Never);

/** Back to where the check-in was opened (Home when it was the first screen). */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

function openLine(lineId: Id, month: MonthKey) {
  router.push({ pathname: "/line/[id]", params: { id: lineId, month } });
}

function openEditor(lineId: Id) {
  router.push({ pathname: "/plan/line/[id]", params: { id: lineId } });
}

function openClose(month: MonthKey) {
  router.push({ pathname: "/close/[month]", params: { month } });
}

type Assigned = {
  tx: Transaction;
  lineName: string;
  /** The upsert before, once `assignLine` answered (for _Annuler_). */
  previous: TransactionUpsert | null;
  /**
   * _Annuler_ tapped: the row stays, with its chips back, until the cache
   * lists the expense again, so it doesn't leave and come back.
   */
  undoing?: true;
};

export type BalanceState = {
  typed: Cents | null;
  saving: "correct" | "same" | null;
  checked: boolean;
};

export function CheckInScreen({ week }: { week?: string }) {
  const { data } = useStoreData();
  const today = deviceToday();
  // The week is chosen once, when the data is first there.
  const day = useRef<IsoDate | null>(null);
  if (data && day.current === null) day.current = reviewDay(week, data, today);
  if (!data || day.current === null)
    return (
      <Screen onBack={leave} navIcon="close" title={C.title}>
        <CheckInSkeleton />
      </Screen>
    );
  return <CheckInLoaded data={data} today={today} day={day.current} />;
}

function CheckInLoaded({
  data,
  today,
  day,
}: {
  data: LocalData;
  today: IsoDate;
  day: IsoDate;
}) {
  const snackbar = useSnackbar();
  const reduced = useReducedMotion();
  const review = useMemo(
    () => localWeekReview(data, today, day),
    [data, today, day],
  );
  // Before setup there is no week to review: Home says what to do.
  useEffect(() => {
    if (review === null) router.replace("/");
  }, [review]);

  // ---- Hors plan à ranger ----
  const [assigned, setAssigned] = useState<Record<Id, Assigned>>({});
  const timers = useRef(new Map<Id, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const all = timers.current;
    return () => {
      for (const t of all.values()) clearTimeout(t);
    };
  }, []);
  // Each row's chips are fixed when it first shows: a chip tapped doesn't
  // reorder the others' under the finger.
  const chips = useRef(new Map<Id, Line[]>());
  const rows = useMemo<UnplannedRowView[]>(() => {
    if (!review) return [];
    const held = Object.values(assigned).map((a) => a.tx);
    return withHeld(review.unplanned, held).map((tx) => {
      let lines = chips.current.get(tx.id);
      if (!lines) {
        lines = chipLines(tx, data, today);
        chips.current.set(tx.id, lines);
      }
      return unplannedRow(tx, data, today, lines);
    });
  }, [review, assigned, data, today]);

  const forget = (id: Id) => {
    const t = timers.current.get(id);
    if (t) clearTimeout(t);
    timers.current.delete(id);
    setAssigned(({ [id]: _, ...rest }) => rest);
  };

  const assign = (tx: Transaction, line: Line) => {
    if (assigned[tx.id]) return;
    haptic("segmentTick");
    setAssigned((a) => ({
      ...a,
      [tx.id]: { tx, lineName: line.name, previous: null },
    }));
    AccessibilityInfo.announceForAccessibility(
      checkInAssigned(line.name).announcement,
    );
    settle(writes.assignLine(tx.id, line.id), {
      done: ({ previous }) => {
        setAssigned((a) => {
          const at = a[tx.id];
          return at ? { ...a, [tx.id]: { ...at, previous } } : a;
        });
        timers.current.set(
          tx.id,
          setTimeout(() => forget(tx.id), ASSIGNED_UNDO_MS),
        );
      },
      failed: (e) => {
        forget(tx.id);
        snackbar.show({ message: correctWriteMessage(e) });
      },
    });
  };

  const undo = (id: Id) => {
    const at = assigned[id];
    if (!at?.previous || at.undoing) return;
    const previous = at.previous;
    const t = timers.current.get(id);
    if (t) clearTimeout(t);
    timers.current.delete(id);
    setAssigned((a) => ({ ...a, [id]: { ...at, undoing: true } }));
    // Forgotten once the cache has it back (or the undo failed).
    settle(writes.undoAssign(id, previous), { always: () => forget(id) });
  };

  // _Autre…_: the line picker for that expense.
  const [picking, setPicking] = useState<Transaction | null>(null);
  const [query, setQuery] = useState("");
  const sections = useMemo(
    () => (picking ? otherLineSections(picking, data, today, query) : []),
    [picking, data, today, query],
  );

  // ---- the balance step ----
  const step = review ? balanceStep(review, data) : null;
  const [balance, setBalance] = useState<BalanceState>({
    typed: null,
    saving: null,
    checked: false,
  });
  const writeBalance = (kind: "correct" | "same") => {
    if (!step || balance.saving) return;
    const typed = kind === "same" ? step.balance : balance.typed;
    if (typed === null) return;
    const gap = typed - step.balance;
    setBalance((b) => ({ ...b, saving: kind }));
    settle(writes.correctBalance(step.accountId, typed), {
      done: ({ transactionId }) => {
        haptic("confirm");
        setBalance({ typed: null, saving: null, checked: true });
        if (transactionId !== null && gap !== 0)
          snackbar.show({
            message: correctedMessage(gap),
            action: {
              label: C.undo,
              // Deleting the adjustment; _Vérifié le_ stays (Phase 4).
              onPress: () => settle(writes.deleteTransaction(transactionId)),
            },
          });
      },
      failed: (e) => {
        setBalance((b) => ({ ...b, saving: null }));
        snackbar.show({ message: correctWriteMessage(e) });
      },
    });
  };

  // ---- Terminer ----
  const [finishing, setFinishing] = useState(false);
  // Two activations may arrive before the loading state is painted.
  const finishStarted = useRef(false);
  const finish = () => {
    if (!review || finishStarted.current) return;
    if (review.doneAt !== null) {
      leave();
      return;
    }
    finishStarted.current = true;
    setFinishing(true);
    settle(writes.markCheckInDone(review.week.start), {
      done: () => {
        haptic("confirm");
        leave();
      },
      failed: (e) => {
        finishStarted.current = false;
        setFinishing(false);
        snackbar.show({ message: correctWriteMessage(e) });
      },
    });
  };

  if (!review)
    return (
      <Screen onBack={leave} navIcon="close" title={C.title}>
        <CheckInSkeleton />
      </Screen>
    );
  const view = checkInView(review, data, today);
  const month = review.monthReminder.month;
  const shown: Record<Id, { lineName: string; canUndo: boolean }> = {};
  for (const [id, a] of Object.entries(assigned) as [Id, Assigned][])
    if (!a.undoing)
      shown[id] = { lineName: a.lineName, canUndo: a.previous !== null };

  return (
    <View style={styles.root}>
      <CheckInPage
        view={view}
        rows={rows}
        assigned={shown}
        groups={data.groups}
        balance={step}
        balanceState={balance}
        finishing={finishing}
        reduced={reduced}
        on={{
          leave,
          finish,
          openClose,
          openLine: (id) => {
            // The month the line is in: its account's own.
            const line = data.lines.find((l) => l.id === id);
            openLine(id, line ? lineMonthOf(line, today, data) : month);
          },
          openEditor,
          openTransaction,
          assign,
          other: (tx) => {
            setQuery("");
            setPicking(tx);
          },
          undo,
          typed: (typed) => setBalance((b) => ({ ...b, typed })),
          correct: () => writeBalance("correct"),
          same: () => writeBalance("same"),
        }}
      />
      {picking ? (
        <LinePickerSheet
          sections={sections}
          query={query}
          onQuery={setQuery}
          selectedId={null}
          onPick={(chip: LikelyLine | null) => {
            // _Hors plan_ is where it already is.
            if (chip) assign(picking, chip.line);
          }}
          onClose={() => setPicking(null)}
        />
      ) : null}
    </View>
  );
}

export type CheckInPageProps = {
  view: CheckInView;
  rows: UnplannedRowView[];
  /** The rows given a line from here, while their _Annuler_ lasts. */
  assigned: Record<Id, { lineName: string; canUndo: boolean }>;
  groups: Group[];
  balance: BalanceStep | null;
  balanceState: BalanceState;
  finishing: boolean;
  reduced: boolean;
  on: {
    leave: () => void;
    finish: () => void;
    openClose: (month: MonthKey) => void;
    openLine: (lineId: Id) => void;
    openEditor: (lineId: Id) => void;
    openTransaction: (id: Id) => void;
    assign: (tx: Transaction, line: Line) => void;
    other: (tx: Transaction) => void;
    undo: (id: Id) => void;
    typed: (cents: Cents | null) => void;
    correct: () => void;
    same: () => void;
  };
};

/** The page for a state (split out so tests can render each one). */
export function CheckInPage({
  view,
  rows,
  assigned,
  groups,
  balance,
  balanceState,
  finishing,
  reduced,
  on,
}: CheckInPageProps) {
  return (
    <Screen
      onBack={on.leave}
      navIcon="close"
      titleContent={
        <CheckInBarTitle
          title={view.title}
          subtitle={view.subtitle}
          doneText={view.doneText}
        />
      }
    >
      <ScreenScrollView contentContainerStyle={styles.content}>
        {view.monthEnded ? (
          <View style={styles.monthEnded} testID="checkin-month-ended">
            <Note>{view.monthEnded.text}</Note>
            <Button
              variant="text"
              label={view.monthEnded.action}
              onPress={() => {
                if (view.monthEnded) on.openClose(view.monthEnded.month);
              }}
            />
          </View>
        ) : null}

        <SectionTitle>{C.sections.week}</SectionTitle>
        {view.total ? (
          <WeekTotal
            spent={view.total.spent}
            range={view.total.range}
            spoken={view.total.spoken}
          />
        ) : (
          <Note>{view.nothingSpent}</Note>
        )}
        {view.lines.map((row) => (
          <LineRow
            key={row.line.id}
            row={row}
            onPress={() => on.openLine(row.line.id)}
            onMove={() => {}}
          />
        ))}
        <MonthLine
          title={view.month.title}
          leftToSpend={view.month.leftToSpend}
          perDay={view.month.perDay}
          perDaySpoken={view.month.perDaySpoken}
        />
        {view.notes.map((note) => (
          <Note key={note} testID="checkin-note">
            {note}
          </Note>
        ))}

        <SectionTitle>{C.sections.unplanned}</SectionTitle>
        {rows.length === 0 ? (
          <Note>{C.nothingToTidy}</Note>
        ) : (
          <>
            <Note tone="pencil">{C.unplannedHint}</Note>
            {rows.map((row) => (
              <Animated.View
                key={row.tx.id}
                layout={reduced ? undefined : ROWS_MOVE}
                exiting={reduced ? ROW_OUT_REDUCED : ROW_OUT}
              >
                <UnplannedItem
                  row={row}
                  groups={groups}
                  assigned={assigned[row.tx.id] ?? null}
                  onOpen={() => on.openTransaction(row.tx.id)}
                  onAssign={(line) => on.assign(row.tx, line)}
                  onOther={() => on.other(row.tx)}
                  onUndo={() => on.undo(row.tx.id)}
                />
              </Animated.View>
            ))}
          </>
        )}

        <SectionTitle>{C.sections.nextWeek}</SectionTitle>
        {view.nextWeek.length === 0 ? (
          <Note>{C.nothingDue}</Note>
        ) : (
          view.nextWeek.map((row) => (
            <UpcomingRow
              key={`${row.item.lineId}:${row.item.dueDate}`}
              row={row}
              onPress={() => on.openEditor(row.line.id)}
              onLongPress={() => on.openEditor(row.line.id)}
              onValidate={() => on.openEditor(row.line.id)}
            />
          ))
        )}

        {balance ? (
          <>
            <SectionTitle>{balance.title}</SectionTitle>
            <BalanceSection
              step={balance}
              typed={balanceState.typed}
              saving={balanceState.saving}
              checked={balanceState.checked}
              onTyped={on.typed}
              onCorrect={on.correct}
              onSame={on.same}
            />
          </>
        ) : null}
      </ScreenScrollView>
      <BottomBar>
        <Button
          variant="primary"
          label={view.button}
          fullWidth
          loading={finishing}
          onPress={on.finish}
          testID="checkin-finish"
        />
      </BottomBar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingBottom: space[6] },
  monthEnded: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    paddingEnd: space[2],
    paddingTop: space[2],
  },
});
