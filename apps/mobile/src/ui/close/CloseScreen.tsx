// `/close/[month]` on Android as locked (D14; cloture-point lock › Clôture;
// month-close.md § As locked): one page, open or closed. Open: × leaves and
// keeps what is done; the slips ask what the month still needs (a bill, the
// bills, where the leftover goes), front one tall; the pocket says what is
// left, with Plan's bar of what really happened; _Novembre en détail_ under
// it. Closed: the same page with a back arrow, where the money went, the
// transfer to make with _C’est fait_, the detail, _Rouvrir_ in the menu.
// Everything reads the phone's store (`closeBundle`); the close and the
// reopen wait until the phone is caught up with Cloud Sync on.
//
// Motion: `close.step.continue-or-return-through-the-review` (the slip goes
// in, the pocket moves up, the next one rises), `close.radio.choose-what-
// happens-to-the-leftover` (the pots' levels), `close.close.cloturer-the-
// budget-month` (the stroke). Reduced: everything at once. What comes with the
// close under the pocket (the pot, its transfer) opens, and leaves, as rows
// do. An answer saved confirms; a refused one says so and stays.
import { LoadingIndicator } from "@expo/ui/jetpack-compose";
import {
  ApiError,
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  CLOTURE_COPY as C,
  type Cents,
  CLOSE_COPY,
  CLOSE_SHARE_START,
  type ClosePreview,
  type CloseShareState,
  COMPTES_COPY,
  closeChanges,
  closeChangeTexts,
  closeShareChoose,
  closeShareSet,
  closeShareStep,
  closeShareView,
  closeSpendingRows,
  type DueItem,
  ERROR_MESSAGES,
  formatMoney,
  type Id,
  type IsoDate,
  inRapports,
  isChangedClose,
  type LocalState,
  lateCarryDestination,
  type MonthKey,
  ownRange,
  postponeTo,
  potColor,
  reopenFirstText,
  spokenMoney,
  UNDATED_COPY,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { syncLocalNow, useRelaySync } from "@/data/local-store";
import { monthInputFor } from "@/data/month-input";
import { dayOf, deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { ConfirmDialog } from "@/ui/system/ConfirmDialog";
import { openNewPot, openPot } from "../accounts/routes";
import { openAddOn, openTransaction } from "../activity/routes";
import { amountTextStyle, textStyle } from "../fonts";
import { useStoreData, useTodayStore } from "../home/store-data";
import { writes } from "../home/writes";
import { FilledPocketArt } from "../objects/FilledPocket";
import { focusOn } from "../objects/focus";
import { Pocket } from "../objects/Pocket";
import { writeErrorMessage } from "../plan/useOnline";
import { EmptyState } from "../pocket/EmptyState";
import { MoneyInText } from "../pocket/MoneyInText";
import { LeadingRow } from "../reports/LeadingRow";
import { openReports } from "../reports/route";
import { settle } from "../settle";
import { Arrival, Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { CrossFade } from "../system/CrossFade";
import { Fade } from "../system/Fade";
import { haptic } from "../system/haptics";
import { IconButton } from "../system/IconButton";
import { BAR_MENU_ANCHOR, OverflowMenu } from "../system/OverflowMenu";
import { PocketHost } from "../system/PocketHost";
import { Reveal } from "../system/Reveal";
import { RowMotion } from "../system/RowMotion";
import { Screen, ScreenScrollView } from "../system/Screen";
import { StoreFailed } from "../system/StoreGate";
import { useSnackbar } from "../system/snackbar";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { AmountSheet } from "./AmountSheet";
import {
  BillsList,
  CloseDetail,
  ClosePocketPage,
  ShareChoice,
  SlipAmount,
  SlipAnswers,
} from "./CloseParts";
import {
  canSync,
  closedSummaryActions,
  runCloseRequest,
  whenCaughtUp,
} from "./close-actions";
import { buildCloseState } from "./close-bundle";
import type { CloseScreenState } from "./close-model";
import {
  billsAnswer,
  type CloseSlip,
  closeDetailView,
  closeHeader,
  closePocketView,
  closeSlips,
  dueText,
  lateLines,
  monthWord,
  sharePots,
} from "./close-page";
import { CLOSE_ANDROID_COPY as A } from "./copy";
import { type Paid, PaidSheet } from "./PaidSheet";
import {
  BarTitle,
  CloseChanges,
  ClosingStroke,
  SlipQuestion,
  SlipsPlace,
  TallSlips,
  useLift,
} from "./PocketSlips";

/** Back to where the close was opened (Home in most cases). */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

type PageState = Extract<CloseScreenState, { kind: "open" | "closed" }>;

/**
 * _Valider les N_: undoing what it wrote failed too. Its message is the
 * sentence that names the bills still answered; `cause` the step's failure.
 */
class HalfUndone extends Error {
  constructor(sentence: string, cause: unknown) {
    super(sentence, { cause });
    this.name = "HalfUndone";
  }
}

/** The close or reopen once the phone is caught up (Cloud Sync on). */
const caughtUpFirst = <T,>(write: () => Promise<T>) =>
  whenCaughtUp(writes.caughtUp, write);

export function CloseScreen({ month }: { month: string }) {
  const { data } = useStoreData();
  const build = useCallback(
    (state: LocalState, today: IsoDate) => buildCloseState(state, today, month),
    [month],
  );
  const { data: built, failed } = useTodayStore(build);
  if (failed)
    return (
      <Screen title={A.close} onBack={leave} navIcon="close">
        <StoreFailed />
      </Screen>
    );
  return (
    <CloseStateView
      state={built ?? { kind: "loading" }}
      data={data}
      param={month}
    />
  );
}

type StateProps = {
  state: CloseScreenState;
  data: LocalData | null;
  param: string;
};

/**
 * The screen for a state (split out so tests can render each one). The one
 * that waits fades out over the page as it arrives, as a skeleton does.
 */
export function CloseStateView(props: StateProps) {
  const waits = props.state.kind === "loading";
  return (
    <View style={styles.root}>
      {waits ? null : <StateScreen {...props} />}
      <Fade shown={waits} style={StyleSheet.absoluteFill}>
        {waits ? <StateScreen {...props} /> : null}
      </Fade>
    </View>
  );
}

function StateScreen({ state, data, param }: StateProps) {
  const title = /^\d{4}-\d{2}$/.test(param)
    ? C.title(monthWord(param as MonthKey))
    : A.close;
  switch (state.kind) {
    case "loading":
      return (
        <Screen title={title} onBack={leave} navIcon="close">
          <Loading />
        </Screen>
      );
    case "notFound":
      return (
        <Screen title={title} onBack={leave} navIcon="close">
          <EmptyState icon="search_off" title={ERROR_MESSAGES.not_found} />
        </Screen>
      );
    case "notOver":
      return (
        <Screen title={title} onBack={leave} navIcon="close">
          <EmptyState
            icon="event_available"
            title={state.text}
            action={
              <Button
                variant="tonal"
                label={C.seeCurrent}
                onPress={() => router.navigate("/")}
                testID="close-see-current"
              />
            }
          />
        </Screen>
      );
    case "closeFirst":
      return (
        <Screen title={title} onBack={leave} navIcon="close">
          <EmptyState
            icon="event_available"
            title={state.text}
            action={
              <Button
                variant="tonal"
                label={state.button}
                onPress={() =>
                  router.replace({
                    pathname: "/close/[month]",
                    params: { month: state.month },
                  })
                }
                testID="close-first"
              />
            }
          />
        </Screen>
      );
    case "unavailable":
      return (
        <Screen title={title} onBack={leave} navIcon="close">
          <EmptyState icon="cloud_off" title={A.online} />
        </Screen>
      );
    case "closed":
    case "open":
      return data ? <ClosePage state={state} data={data} /> : null;
  }
}

/** `LoadingIndicator` centered; _Calcul du mois…_ after 2 s. */
function Loading() {
  const { colors } = useTheme();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 2000);
    return () => clearTimeout(t);
  }, []);
  return (
    <View style={styles.loading} accessibilityLiveRegion="polite">
      <PocketHost style={styles.indicator}>
        <LoadingIndicator color={colors.primary} />
      </PocketHost>
      {/* In the middle of the page: it fades in, a height has no edge there. */}
      <RowMotion scope="slow" own={false}>
        {slow ? (
          <Text
            key="slow"
            style={[
              textStyle("bodyMedium"),
              { color: colors.onSurfaceVariant },
            ]}
          >
            {CLOSE_COPY.loading}
          </Text>
        ) : null}
      </RowMotion>
    </View>
  );
}

/** The bar's title: _Clôturer novembre_ over _Du 5 novembre au 4 décembre_. */
function ClosePage({ state, data }: { state: PageState; data: LocalData }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const snackbar = useSnackbar();
  const online = canSync(useRelaySync());
  const today = deviceToday();
  const open = state.kind === "open";
  const snapshot = open ? state.preview : state.close.snapshot;
  const month = snapshot.month;
  const word = monthWord(month);
  const next = monthWord(addMonths(month, 1));
  const header = closeHeader(snapshot, open ? null : state.close.closedAt);

  // A sync now brings the other devices' changes in before the figures are read.
  useEffect(() => {
    if (online && open) void syncLocalNow();
  }, [online, open]);

  // ---- the slips and their drop ----
  const live = useMemo(
    () => (open ? closeSlips(state.preview, data.lines) : []),
    [open, state, data.lines],
  );
  const [held, setHeld] = useState<CloseSlip[] | null>(null);
  const [dropping, setDropping] = useState(false);
  const [landing, setLanding] = useState(false);
  const [arriving, setArriving] = useState<string | null>(null);
  const [stroke, setStroke] = useState(false);
  const busy = useRef(false);
  const question = useRef<HostInstance | null>(null);
  // The month as it was reviewed, once a close was refused because it changed
  // since: the front slip says what, until the next answer. With the names it
  // had then: a line deleted elsewhere has none now.
  const [reviewed, setReviewed] = useState<{
    preview: ClosePreview;
    nameOf: (id: Id) => string;
  } | null>(null);
  const changesRef = useRef<HostInstance | null>(null);
  const scroll = useRef<ScrollViewInstance | null>(null);
  const lift = useLift(reduced);
  const shown = held ?? live;
  const front = shown[0];
  if (landing) {
    setLanding(false);
    setArriving(live[0]?.key ?? null);
    if (live.length === 0) setStroke(!reduced);
  }
  useEffect(() => {
    if (arriving !== null) focusOn(() => question.current);
  }, [arriving]);

  /** Writes the answer; saved, the slip goes in. Rejected: it stays. */
  const answer = (write: () => Promise<unknown>): Promise<void> => {
    if (busy.current || !front) return Promise.resolve();
    busy.current = true;
    setHeld(shown);
    setArriving(null);
    return write().then(
      () => {
        setReviewed(null);
        setDropping(true);
      },
      (e) => {
        haptic("reject");
        busy.current = false;
        setHeld(null);
        throw e;
      },
    );
  };
  const failed = (e: unknown) =>
    snackbar.show({ message: writeErrorMessage(e) });
  const dropped = () => {
    lift.arm();
    setDropping(false);
    setHeld(null);
    setLanding(true);
    busy.current = false;
  };

  // ---- one bill ----
  // Only an open account pays: an archived one is never offered.
  const payable = (id: Id | null | undefined): Id | null =>
    data.accounts.some(
      (a) => a.id === id && a.archivedAt === null && a.kind !== "loan",
    )
      ? (id as Id)
      : null;
  const payer = (lineId: Id): Id | null =>
    payable(data.lines.find((l) => l.id === lineId)?.defaultAccountId) ??
    payable(data.settings?.defaultAccountId) ??
    data.accounts.find((a) => a.archivedAt === null && a.kind !== "loan")?.id ??
    null;
  const nameOf = (lineId: Id) =>
    data.lines.find((l) => l.id === lineId)?.name ?? "";
  /** Where a bill is paid from; none left to pay from is said, not skipped. */
  const payerOf = (lineId: Id): Id => {
    const accountId = payer(lineId);
    if (!accountId)
      throw new ApiError(404, "not_found", COMPTES_COPY.goneAccount);
    return accountId;
  };
  const validate = (
    lineId: Id,
    m: MonthKey,
    amount: Cents,
    date: IsoDate,
    from?: Id | null,
  ) =>
    answer(async () => {
      const accountId = payable(from) ?? payerOf(lineId);
      const { transactionId } = await writes.validateDue({
        lineId,
        month: m,
        amount,
        accountId,
        date,
      });
      haptic("confirm");
      snackbar.show({
        message: C.paidSnack(nameOf(lineId), formatMoney(amount)),
        action: {
          label: C.cancel,
          onPress: () => settle(writes.undoValidate(transactionId)),
        },
      });
    });
  const notPaid = (lineId: Id, m: MonthKey) =>
    void answer(async () => {
      const body = { lineId, month: m };
      // No haptic: no money moved.
      const receipt = await writes.skipDue(body);
      snackbar.show({
        message: C.notPaidSnack(nameOf(lineId), word),
        action: {
          label: C.cancel,
          onPress: () => settle(writes.undoSkip(receipt), { failed }),
        },
      });
    }).catch(failed);

  // ---- a purchase with no date, not made ----
  const planned = (
    write: () => Promise<{ message: string; undo: () => Promise<unknown> }>,
  ) =>
    void answer(async () => {
      // No haptic: no money moved.
      const { message, undo } = await write();
      snackbar.show({
        message,
        action: {
          label: C.cancel,
          onPress: () => settle(undo(), { failed }),
        },
      });
    }).catch(failed);
  const postpone = (lineId: Id) =>
    planned(async () => {
      const { result, undo } = await writes.postpone(lineId, month);
      return { message: UNDATED_COPY.moved(result.month), undo };
    });
  const leaveOut = (lineId: Id) =>
    planned(async () => {
      const { undo } = await writes.skipUndated(lineId, month);
      return { message: UNDATED_COPY.skipped, undo };
    });

  // ---- several bills ----
  const [off, setOff] = useState<ReadonlySet<Id>>(new Set());
  // What _Autre montant_ said of a bill: its amount, its day, its account.
  const [paid, setPaid] = useState<Record<Id, Paid>>({});
  const [paying, setPaying] = useState<{
    item: DueItem;
    single: boolean;
  } | null>(null);
  const validateBills = (items: CloseSlip & { kind: "bills" }) =>
    void answer(async () => {
      const plan = billsAnswer(items.items, {
        off,
        amounts: Object.fromEntries(
          Object.entries(paid).map(([id, p]) => [id, p.amount]),
        ),
      });
      // What was written, in order, each with how to undo it.
      const done: {
        lineId: Id;
        validated: boolean;
        undo: () => Promise<unknown>;
      }[] = [];
      const undo = async () => {
        for (const d of done) await d.undo();
      };
      // Every bill's account first: nothing is written if one has none.
      const paying = plan.validate.map((v) => ({
        ...v,
        accountId: payable(paid[v.lineId]?.accountId) ?? payerOf(v.lineId),
        date:
          paid[v.lineId]?.date ??
          items.items.find((i) => i.lineId === v.lineId)?.dueDate ??
          today,
      }));
      try {
        for (const v of paying) {
          const r = await writes.validateDue(v);
          done.push({
            lineId: v.lineId,
            validated: true,
            undo: () => writes.undoValidate(r.transactionId),
          });
        }
        for (const body of plan.skip) {
          const r = await writes.skipDue(body);
          done.push({
            lineId: body.lineId,
            validated: false,
            undo: () => writes.undoSkip(r),
          });
        }
      } catch (e) {
        // Refused partway: what was written goes back, the last first, and
        // the slip stays. An undo refused too is said: the bills that stay
        // as answered, by name (D14 XV2), never half-applied silently.
        const stayed: typeof done = [];
        for (const d of [...done].reverse())
          await d.undo().catch(() => stayed.unshift(d));
        if (stayed.length === 0) throw e;
        const names = (validated: boolean) =>
          stayed
            .filter((d) => d.validated === validated)
            .map((d) => nameOf(d.lineId));
        throw new HalfUndone(C.rollbackFailed(names(true), names(false)), e);
      }
      if (plan.validate.length > 0) haptic("confirm");
      snackbar.show({
        message: C.validateBills(plan.validate.length, items.items.length),
        action: {
          label: C.cancel,
          onPress: () => settle(undo(), { failed }),
        },
      });
    }).catch((e) =>
      e instanceof HalfUndone
        ? snackbar.show({ message: e.message })
        : failed(e),
    );

  // ---- where the leftover goes ----
  // The leftover's slip asks from the open month: while it falls after
  // _Clôturer_ the store already says closed, and the slip keeps its words.
  const [lastOpen, setLastOpen] = useState(open ? state : null);
  if (open && lastOpen !== state) setLastOpen(state);
  const asked = open ? state : held !== null ? lastOpen : null;
  const potsOf = useCallback(
    (list: PageState["pots"], { archived = false } = {}) =>
      (list ?? [])
        .filter(
          (p) =>
            archived ||
            data.pots.some((d) => d.id === p.id && d.archivedAt === null),
        )
        .map((p) => {
          const pot = data.pots.find((d) => d.id === p.id);
          return {
            id: p.id,
            name: p.name,
            balance: p.balance,
            available: p.available,
            icon: pot?.icon ?? "savings",
            color: potColor(p.id, { lines: data.lines, groups: data.groups }),
            goal: p.targetAmount,
          };
        }),
    [data.pots, data.lines, data.groups],
  );
  const askedPots = useMemo(() => potsOf(asked?.pots), [potsOf, asked]);
  const toChoose = asked
    ? asked.preview.leftover - (asked.preview.alreadySent?.amount ?? 0)
    : 0;
  const shareInput = {
    leftover: toChoose,
    pots: toChoose < 0 ? askedPots.filter((p) => p.available > 0) : askedPots,
    nextMonthDays: budgetMonthRange(addMonths(month, 1), data.rules).days,
  };
  const [share, setShare] = useState<CloseShareState>(CLOSE_SHARE_START);
  const [shareError, setShareError] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  // _Créer une poche_ left for its page: back with one, it is the choice.
  const [making, setMaking] = useState(false);
  const made = making ? shareInput.pots[0] : undefined;
  if (made) {
    setMaking(false);
    setShare(closeShareChoose(shareInput, made.id));
  }
  const [closing, setClosing] = useState(false);
  const shareView = closeShareView(shareInput, share);
  const chosenPot = shareView.pots.find((p) => p.selected);
  const potViews = sharePots(shareView.pots, shareInput.pots);
  const over = shareView.kind === "short";
  const nextNote =
    shareView.step && shareView.nextMonth.rest !== 0
      ? {
          text: C.restChange(
            formatMoney(Math.abs(shareView.nextMonth.rest)),
            over,
          ),
          spoken: C.restChange(
            spokenMoney(Math.abs(shareView.nextMonth.rest)),
            over,
          ),
        }
      : {
          text: C.perDay(
            formatMoney(Math.abs(shareView.nextMonth.perDay)),
            over,
          ),
          spoken: C.perDay(
            spokenMoney(Math.abs(shareView.nextMonth.perDay)),
            over,
          ),
        };
  /** The first pot (or _En décembre_): TalkBack goes there when none is chosen. */
  const firstChoice = useRef<HostInstance | null>(null);
  const runClose = () => {
    if (!asked || closing || busy.current) return;
    if (shareView.needsChoice) {
      haptic("reject");
      setShareError(C.noChoice);
      AccessibilityInfo.announceForAccessibility(C.noChoice);
      focusOn(() => firstChoice.current);
      return;
    }
    const seen = asked.preview;
    setClosing(true);
    void answer(
      () =>
        new Promise<void>((resolve, reject) =>
          runCloseRequest(month, {
            send: () =>
              caughtUpFirst(() =>
                writes.closeMonth(month, shareView.choice, seen),
              ),
            show: snackbar.show,
            closed: () => {
              haptic("confirm");
              resolve();
            },
            failed: (e) => {
              if (isChangedClose(e)) setReviewed({ preview: seen, nameOf });
              reject(new Error("refused"));
            },
            retry: runClose,
            undo: () => settle(caughtUpFirst(() => writes.reopenMonth(month))),
            settled: () => setClosing(false),
          }),
        ),
    ).catch(() => {});
  };

  // ---- closed: the pot, the transfer, Rouvrir ----
  const [menu, setMenu] = useState(false);
  const [asking, setAsking] = useState(false);
  const reopening = useRef(false);
  // The pot the closed month's leftover went to, archived since or not
  // (a closed month's bundle lists the archived pots too).
  const choice = !open ? state.close.leftoverChoice : null;
  const closedPot =
    choice?.kind === "pot"
      ? (potsOf(state.pots, { archived: true }).find(
          (p) => p.id === choice.potId,
        ) ?? null)
      : null;
  const split = !open
    ? (state.split ?? {
        pot:
          state.close.leftoverChoice?.kind === "pot"
            ? state.close.snapshot.leftover
            : 0,
        nextMonth:
          state.close.leftoverChoice?.kind === "carry"
            ? state.close.snapshot.leftover
            : 0,
      })
    : null;
  const transfer = !open
    ? ((state.transfers ?? []).find(
        (t) =>
          t.sourceMonth === month &&
          (t.kind === "leftoverToPot" || t.kind === "coverFromPot") &&
          t.doneAt === null &&
          t.deletedAt === null,
      ) ?? null)
    : null;
  const later = data.closes
    .filter((c) => c.reopenedAt === null && c.month > month)
    .map((c) => c.month)
    .sort();
  const blockedBy = later[later.length - 1] ?? null;
  const actions = closedSummaryActions({
    month,
    reopen: {
      label: blockedBy ? reopenFirstText(blockedBy) : C.reopen(word),
      blockedBy,
    },
    online,
    show: snackbar.show,
    setMenu,
    setAsking,
    send: (m) =>
      caughtUpFirst(() => writes.reopenMonth(m)).then(
        () => haptic("confirm"),
        (e) => {
          haptic("reject");
          throw e;
        },
      ),
    busy: reopening,
    retryUnsent: () => void syncLocalNow(),
    seeMonth: (m) =>
      router.push({ pathname: "/close/[month]", params: { month: m } }),
  });
  const markDone = () => {
    if (!transfer) return;
    settle(writes.markTransferDone(transfer.id, today), {
      done: ({ transactionId }) => {
        haptic("confirm");
        snackbar.show({
          message: C.movedSnack(
            formatMoney(transfer.amount),
            transfer.kind === "leftoverToPot"
              ? (closedPot?.name ?? null)
              : null,
          ),
          action: {
            label: C.cancel,
            onPress: () => settle(writes.undoTransferDone(transactionId)),
          },
        });
      },
      failed: (e) => {
        haptic("reject");
        failed(e);
      },
    });
  };

  // ---- the views ----
  const pocketView = closePocketView(
    open ? state.preview : state.close.snapshot,
    {
      closed:
        open || !split
          ? null
          : {
              potName: closedPot?.name ?? null,
              split,
              carry: state.close.leftoverChoice?.kind === "carry",
            },
    },
  );
  const input = monthInputFor(data, month, today);
  const rows = input
    ? closeSpendingRows(input, open ? null : state.close.closedAt, snapshot)
    : { unplanned: [], late: [] };
  const detail = closeDetailView(snapshot, {
    rules: data.rules,
    lines: data.lines,
    unplanned: rows.unplanned.map(({ tx, amount }) => ({
      id: tx.id,
      name: tx.name?.trim() || tx.description?.trim() || C.split.unplanned,
      amount,
    })),
    unresolved: open ? state.preview.unresolved : [],
    undone: open ? state.preview.undone : [],
    skipped: open ? [] : state.close.effects.skippedLineIds,
  });
  const late = lateLines(
    rows.late.map(({ tx, amount }) => ({
      id: tx.id,
      name:
        tx.name?.trim() ||
        tx.description?.trim() ||
        (tx.lineId && nameOf(tx.lineId)) ||
        C.split.unplanned,
      amount,
      createdOn: dayOf(tx.createdAt),
    })),
    input ? lateCarryDestination(input, rows.late) : null,
    open ? undefined : state.lateChange,
  );

  // The front slip's question and answers.
  const frontBody = (() => {
    if (!front) return null;
    if (front.kind === "bill") {
      const { item } = front;
      return (
        <>
          <SlipQuestion
            title={front.name}
            sub={dueText(item)}
            titleRef={question}
          />
          <SlipAmount cents={item.planned} planned />
          <SlipAnswers
            primary={{
              label: C.validate(formatMoney(item.planned)),
              spoken: C.validate(spokenMoney(item.planned)),
              onPress: () =>
                void validate(
                  item.lineId,
                  item.month,
                  item.planned,
                  item.dueDate,
                ).catch(failed),
            }}
            second={{
              label: C.otherAmount,
              onPress: () => setPaying({ item, single: true }),
            }}
            third={{
              label: C.notPaidIn(word),
              onPress: () => notPaid(item.lineId, item.month),
            }}
          />
        </>
      );
    }
    if (front.kind === "undated") {
      const { lineId } = front;
      const line = data.lines.find((l) => l.id === lineId);
      const to = line && input ? postponeTo(line, month, input) : null;
      // Noted on the last day of the month its account keeps.
      const date =
        line && input ? ownRange(line, month, input).end : snapshot.range.end;
      const skip = {
        label: UNDATED_COPY.skip,
        onPress: () => leaveOut(lineId),
      };
      return (
        <>
          <SlipQuestion
            title={front.name}
            sub={UNDATED_COPY.undone(front.planned)}
            titleRef={question}
          />
          <SlipAnswers
            primary={{
              label: UNDATED_COPY.note,
              onPress: () => openAddOn({ line: lineId, date }),
            }}
            second={
              to
                ? {
                    label: UNDATED_COPY.move(to),
                    onPress: () => postpone(lineId),
                  }
                : skip
            }
            third={to ? skip : undefined}
            stacked
          />
        </>
      );
    }
    if (front.kind === "bills") {
      const ticked = front.items.filter((i) => !off.has(i.lineId)).length;
      return (
        <>
          <SlipQuestion
            title={C.billsTitle}
            sub={C.billsSub}
            titleRef={question}
          />
          <BillsList
            rows={front.items.map((i) => ({
              lineId: i.lineId,
              name: nameOf(i.lineId),
              amount: paid[i.lineId]?.amount ?? i.planned,
              changed: paid[i.lineId] !== undefined,
              on: !off.has(i.lineId),
            }))}
            onTick={(lineId, on) =>
              setOff((s) => {
                const n = new Set(s);
                if (on) n.delete(lineId as Id);
                else n.add(lineId as Id);
                return n;
              })
            }
            onAmount={(lineId) => {
              const i = front.items.find((x) => x.lineId === lineId);
              if (i) setPaying({ item: i, single: false });
            }}
          />
          <Button
            object
            variant="primary"
            fullWidth
            label={C.validateBills(ticked, front.items.length)}
            onPress={() => validateBills(front)}
            testID="close-bills-validate"
          />
        </>
      );
    }
    const title =
      shareView.kind === "none"
        ? C.nothingLeft
        : over
          ? C.whereFrom(formatMoney(shareView.amount))
          : C.whereTo(formatMoney(shareView.amount));
    return (
      <>
        <SlipQuestion title={title} titleRef={question} />
        {shareView.kind === "none" ? null : (
          <ShareChoice
            view={shareView}
            pots={potViews}
            nextLabel={C.inMonth(next)}
            nextNote={nextNote}
            error={shareError}
            firstRef={firstChoice}
            choice={JSON.stringify(share)}
            onChoose={(to) => {
              setShareError(null);
              setMaking(false);
              setShare(closeShareChoose(shareInput, to as Id | "nextMonth"));
            }}
            onStep={(d) => setShare((s) => closeShareStep(shareInput, s, d))}
            onType={() => setTyping(true)}
            onCreate={
              !over && shareInput.pots.length === 0
                ? () => {
                    setMaking(true);
                    openNewPot();
                  }
                : null
            }
          />
        )}
        <Reveal open={!online} gap={space[3]}>
          <Text
            style={[
              textStyle("bodyMedium"),
              { color: theme.colors.onSurfaceVariant },
            ]}
            testID="close-offline"
          >
            {A.offline}
          </Text>
        </Reveal>
        <Button
          object
          variant="primary"
          fullWidth
          label={online ? C.closeMonth(word) : A.online}
          loading={closing}
          disabled={!online}
          onPress={runClose}
          testID="close-submit"
        />
      </>
    );
  })();

  const changes =
    reviewed && open
      ? closeChangeTexts(
          closeChanges(reviewed.preview, state.preview),
          (id) => nameOf(id) || reviewed.nameOf(id),
          next,
        )
      : [];
  const changed = changes.length > 0;
  useEffect(() => {
    if (!reviewed || !changed) return;
    scroll.current?.scrollTo({ y: 0, animated: !reduced });
    focusOn(() => changesRef.current);
  }, [reviewed, changed, reduced]);

  const answered = !open || live.length === 0;
  return (
    <View style={styles.root}>
      <Screen
        onBack={leave}
        navIcon={open ? "close" : "back"}
        titleContent={<BarTitle {...header} />}
        actions={
          open ? null : (
            <IconButton
              icon="more_horiz"
              label={C.moreActions}
              onPress={() => setMenu(true)}
              testID="close-more"
            />
          )
        }
      >
        <ScreenScrollView ref={scroll} contentContainerStyle={styles.content}>
          <Arrival>
            <Arrive index={0}>
              <SlipsPlace lift={lift}>
                {shown.length > 0 ? (
                  <TallSlips
                    slips={shown}
                    front={
                      <>
                        <CloseChanges ref={changesRef} texts={changes} />
                        {frontBody}
                      </>
                    }
                    dropping={dropping}
                    onDropped={dropped}
                    arriving={arriving}
                    reduced={reduced}
                    testID="close-slips"
                  />
                ) : answered ? (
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
                      key: "close",
                      name: header.title,
                      content: (
                        <ClosePocketPage view={pocketView} reduced={reduced} />
                      ),
                    },
                  ]}
                />
              </Arrive>
              <RowMotion scope={month} gap={space[5]}>
                {!open && closedPot && split && split.pot !== 0 ? (
                  <ClosedPot
                    key="pot"
                    pot={closedPot}
                    transfer={
                      transfer
                        ? {
                            amount: transfer.amount,
                            cover: transfer.kind === "coverFromPot",
                          }
                        : null
                    }
                    onDone={markDone}
                    onOpen={
                      data.pots.some(
                        (p) => p.id === closedPot.id && p.archivedAt === null,
                      )
                        ? () => openPot(closedPot.id)
                        : null
                    }
                  />
                ) : null}
              </RowMotion>
              <Arrive index={1}>
                <CloseDetail
                  view={detail}
                  late={late}
                  onOpen={openTransaction}
                />
              </Arrive>
            </View>
          </Arrival>
        </ScreenScrollView>
      </Screen>
      {paying ? (
        <PaidSheet
          name={nameOf(paying.item.lineId)}
          month={paying.item.month}
          planned={paying.item.planned}
          start={paid[paying.item.lineId]?.amount ?? paying.item.planned}
          date={paid[paying.item.lineId]?.date ?? paying.item.dueDate}
          accountId={
            payable(paid[paying.item.lineId]?.accountId) ??
            payer(paying.item.lineId)
          }
          today={today}
          rules={data.rules}
          accounts={data.accounts.filter((a) => payable(a.id) !== null)}
          onPaid={async (p) => {
            const { lineId, month: m } = paying.item;
            if (paying.single) {
              await validate(lineId, m, p.amount, p.date, p.accountId);
            } else {
              setPaid((all) => ({ ...all, [lineId]: p }));
              setOff((s) => {
                const n = new Set(s);
                n.delete(lineId);
                return n;
              });
            }
          }}
          onClose={() => setPaying(null)}
        />
      ) : null}
      {typing && chosenPot ? (
        <AmountSheet
          title={C.shareTitle}
          label={C.amountField}
          start={shareView.step?.put ?? null}
          hint={() => C.goal(formatMoney(chosenPot.max))}
          button={C.validateButton}
          onDone={(put) => setShare((s) => closeShareSet(shareInput, s, put))}
          onClose={() => setTyping(false)}
        />
      ) : null}
      {open ? null : (
        <OverflowMenu
          open={menu}
          onClose={() => setMenu(false)}
          anchor={[BAR_MENU_ANCHOR, { top: insets.top + size.topAppBarSmall }]}
          groups={[
            [
              ...(inRapports(month, budgetMonthOf(today, data.rules))
                ? [
                    {
                      label: C.seeReports,
                      onPress: () => {
                        setMenu(false);
                        openReports(month);
                      },
                    },
                  ]
                : []),
              { label: C.reopen(word), onPress: actions.menuItem },
            ],
          ]}
        />
      )}
      {asking ? (
        <ConfirmDialog
          title={C.reopenTitle(word)}
          body={C.reopenBody(transfer ? formatMoney(transfer.amount) : null)}
          confirm={C.reopenButton}
          cancel={C.cancel}
          onConfirm={actions.confirm}
          onClose={actions.cancel}
        />
      ) : null}
    </View>
  );
}

/** Closed: the pot with its new balance, and the transfer to make with _C’est fait_. */
function ClosedPot({
  pot,
  transfer,
  onDone,
  onOpen,
}: {
  pot: {
    id: Id;
    name: string;
    icon: string;
    color: ReturnType<typeof potColor>;
    balance: Cents;
    goal: Cents | null;
  };
  transfer: { amount: Cents; cover: boolean } | null;
  onDone: () => void;
  /** The pot's page (HZ-73); null once it is archived. */
  onOpen: (() => void) | null;
}) {
  const { colors, pocket } = useTheme();
  // The pot page's own size (PotEditor), as the lock draws both alike.
  const big = amountTextStyle("display", "real");
  const view = {
    id: pot.id,
    name: pot.name,
    icon: pot.icon,
    color: pot.color,
    amount: formatMoney(pot.balance),
    goal: "",
    level:
      pot.goal === null ? 1 : Math.max(0, Math.min(1, pot.balance / pot.goal)),
    spoken: "",
  };
  return (
    <View style={styles.sent} testID="close-sent">
      <LeadingRow
        onPress={onOpen}
        label={`${spokenMoney(pot.balance)}, ${pot.goal === null ? pot.name : C.potGoal(pot.name, spokenMoney(pot.goal))}`}
        style={styles.sentPot}
        testID="close-pot-page"
      >
        <View style={styles.sentArt}>
          <FilledPocketArt variant="detail" view={view} />
        </View>
        <View style={styles.grow}>
          <CrossFade value={pot.balance}>
            <MoneyInText
              style={[big, { color: colors.onSurface }]}
              adjustsFontSizeToFit
              numberOfLines={1}
            >
              {formatMoney(pot.balance)}
            </MoneyInText>
          </CrossFade>
          <MoneyInText
            style={[textStyle("bodyMedium"), { color: pocket.pencil }]}
          >
            {pot.goal === null
              ? pot.name
              : C.potGoal(pot.name, formatMoney(pot.goal))}
          </MoneyInText>
        </View>
      </LeadingRow>
      <RowMotion scope={pot.id} gap={space[3]}>
        {transfer ? (
          <View key="transfer" style={styles.loose}>
            <MoneyInText
              accessibilityLabel={C.toMove(
                spokenMoney(transfer.amount),
                transfer.cover,
              )}
              style={[
                textStyle("bodyMedium"),
                styles.grow,
                { color: colors.onSurface },
              ]}
            >
              {C.toMove(formatMoney(transfer.amount), transfer.cover)}
            </MoneyInText>
            <Button
              variant="tonal"
              label={C.done}
              onPress={onDone}
              testID="close-done"
            />
          </View>
        ) : null}
      </RowMotion>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  indicator: { width: size.loadingIndicator, height: size.loadingIndicator },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space[3],
  },
  content: { paddingHorizontal: space[4], paddingBottom: space[10] },
  below: { gap: space[5] },
  sent: { gap: space[3] },
  sentPot: { flexDirection: "row", alignItems: "center", gap: space[4] },
  sentArt: { width: size.potPage + space[6] },
  grow: { flex: 1 },
  loose: { flexDirection: "row", alignItems: "center", gap: space[3] },
});
