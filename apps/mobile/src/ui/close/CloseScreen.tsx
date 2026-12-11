// `/close/[month]` on Android (month-close.md; Phase 5 plan, Task MC1): the
// close's steps for a past open month, the read-only summary of a closed one
// (_Rouvrir_ in the overflow, the reopen dialog), and the states in between
// (month not over, an earlier month open, loading). Everything reads the
// phone's data, offline as online; closing and reopening are online only
// (the store sends the queue first and refuses while ops are unsent).
import {
  AlertDialog,
  Text as ComposeText,
  TextButton,
} from "@expo/ui/jetpack-compose";
import {
  CLOSE_COPY as C,
  dueSkippedMessage,
  dueValidatedMessage,
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  type MonthKey,
} from "@pocket/shared";
import { motion, size, space } from "@pocket/tokens";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  BackHandler,
  Pressable,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccounts } from "@/data/accounts";
import { useLocalData } from "@/data/local";
import {
  closeMonth,
  reopenMonth,
  skipDue,
  undoSkip,
  validateDue,
} from "@/data/mutations";
import { syncNow, useSyncStatus } from "@/data/sync";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { openAfterClose } from "../activity/routes";
import { potLookup } from "../add/pot-payment";
import { amountTextStyle, textStyle } from "../fonts";
import { UpcomingRow } from "../home/HomeRows";
import { ValidateSheet } from "../home/HomeSheets";
import {
  type HomeUpcomingRow,
  homeContext,
  upcomingRowFor,
} from "../home/home-model";
import { FormError } from "../plan/FormError";
import { BAR_MENU_ANCHOR, OverflowMenu } from "../plan/OverflowMenu";
import { useOnline } from "../plan/useOnline";
import { EmptyState } from "../pocket/EmptyState";
import { settle } from "../settle";
import { useRetryPending } from "../sync/useRetryPending";
import { BottomBar } from "../system/BottomBar";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { PocketHost } from "../system/PocketHost";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import {
  CloseBarTitle,
  LeftoverChoice,
  LinesContent,
  stepEntering,
} from "./CloseParts";
import {
  closedSummaryActions,
  leavingOnce,
  runCloseRequest,
} from "./close-actions";
import {
  type CloseScreenState,
  type CloseStep,
  closedSummaryView,
  closeLabel,
  closeLinesView,
  closeRequest,
  closeScreenState,
  closeSteps,
  closeTitle,
  coverNote,
  type LeftoverView,
  leftoverView,
  moreActionsLabel,
  potAfterText,
  remainingDueText,
  reopenTitle,
  stepSpoken,
  stepText,
  unsentNote,
} from "./close-model";
import { CLOSE_ANDROID_COPY as A } from "./copy";

/** Back to where the close was opened (Home in most cases). */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

function openLine(lineId: Id | "unplanned", month: MonthKey) {
  router.push({ pathname: "/line/[id]", params: { id: lineId, month } });
}

type OpenState = Extract<CloseScreenState, { kind: "open" }>;

export function CloseScreen({ month }: { month: string }) {
  const { data } = useLocalData();
  const today = deviceToday();
  const live = useMemo(
    () => closeScreenState(data, month, today),
    [data, month, today],
  );
  // The store writes the close into the cache before its answer returns:
  // the flow stays on screen while its own close lands, instead of the
  // summary flashing in before the screen leaves.
  const [pinned, setPinned] = useState<OpenState | null>(null);
  return (
    <CloseStateView
      state={pinned ?? live}
      data={data}
      param={month}
      onClosing={setPinned}
    />
  );
}

/** The screen for a state (split out so tests can render each one). */
export function CloseStateView({
  state,
  data,
  param,
  onClosing,
}: {
  state: CloseScreenState;
  data: LocalData | null;
  param: string;
  /** The flow's close started (its state, kept on screen) or failed (null). */
  onClosing?: (state: OpenState | null) => void;
}) {
  const title = /^\d{4}-\d{2}$/.test(param)
    ? closeTitle(param as MonthKey)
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
          <EmptyState icon="event_available" title={state.text} />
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
      return data ? <ClosedSummary state={state} data={data} /> : null;
    case "open":
      return data ? (
        <CloseFlow state={state} data={data} onClosing={onClosing} />
      ) : null;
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
      <ActivityIndicator size="large" color={colors.primary} />
      {slow ? (
        <Text
          style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
        >
          {C.loading}
        </Text>
      ) : null}
    </View>
  );
}

// ---- the steps ----

function CloseFlow({
  state,
  data,
  onClosing,
}: {
  state: OpenState;
  data: LocalData;
  onClosing?: (state: OpenState | null) => void;
}) {
  const { preview } = state;
  const month = preview.month;
  const online = useOnline();
  const snackbar = useSnackbar();
  const reduced = useReducedMotion();
  const { pots } = useAccounts();
  const today = deviceToday();

  // The steps are fixed when the flow opens: resolving the due items in
  // step 1 doesn't take the step away under the owner.
  const [steps] = useState<CloseStep[]>(() =>
    closeSteps(preview.unresolved.length > 0),
  );
  const [index, setIndex] = useState(0);
  const direction = useSharedValue(0);
  const step = steps[index] ?? "lines";
  // Whether a step move was made: the step the flow opens on doesn't slide,
  // so it gets no entering animation at all (a layout animation registered
  // for it left step 1 blank once on the device, gate 5c).
  const [moved, setMoved] = useState(false);
  const go = (to: number) => {
    direction.set(to > index ? 1 : -1);
    setMoved(true);
    setIndex(to);
  };
  // After the close, the flow leaves once: when the pause runs out, or at
  // once on back; the pause's timer goes with the screen.
  const [leaving] = useState(() =>
    leavingOnce(leave, {
      set: (run, ms) => setTimeout(run, ms),
      clear: (timer) => clearTimeout(timer),
    }),
  );
  useEffect(() => leaving.dispose, [leaving]);
  const [done, setDone] = useState(false);
  const back = () => (done || index === 0 ? leaving.leave() : go(index - 1));

  // Ops still unsent: sent now so the figures are final; until they are,
  // step 2 says so and the final button waits (patterns.md § Month close).
  // A failed one adds _Réessayer_ to the note (wave 5d, decision 2).
  const sync = useSyncStatus();
  const note = unsentNote(sync, data.delivery);
  const unsent = note?.text ?? null;
  // The sync sheet's _Réessayer_ (useRetryPending): busy while it runs.
  const pending = useRetryPending();
  const retry = note?.retry
    ? {
        label: note.retry.label,
        loading: pending.retrying,
        onPress: () => {
          if (note.retry) pending.retry(note.retry);
        },
      }
    : null;
  useEffect(() => {
    if (online) void syncNow();
  }, [online]);

  // Hardware back is the flow's own only while it is the focused screen: a
  // line opened from step 2 pops itself (RN calls the newest listener first,
  // so one left registered under a pushed screen took its back).
  const backRef = useRef(back);
  backRef.current = back;
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        backRef.current();
        return true;
      });
      return () => sub.remove();
    }, []),
  );

  const spoken = stepSpoken(index, steps.length, step);
  useEffect(() => {
    if (direction.get() !== 0)
      AccessibilityInfo.announceForAccessibility(spoken);
  }, [spoken, direction]);

  // Each step opens at its top, not at the last step's scroll offset.
  const scroller = useRef<ScrollViewInstance | null>(null);
  useEffect(() => {
    if (index >= 0) scroller.current?.scrollTo({ y: 0, animated: false });
  }, [index]);

  // Step 1.
  const ctx = useMemo(() => homeContext(data, today), [data, today]);
  const dueRows = useMemo(
    () =>
      preview.unresolved
        .map((item) => upcomingRowFor(item, ctx))
        .filter((r): r is HomeUpcomingRow => r !== null),
    [preview.unresolved, ctx],
  );
  const [validating, setValidating] = useState<HomeUpcomingRow | null>(null);

  // Step 2.
  const [expanded, setExpanded] = useState(false);
  const lines = useMemo(
    () =>
      closeLinesView(preview, {
        lines: data.lines,
        groups: data.groups,
        firstMonth: state.firstMonth,
      }),
    [preview, data.lines, data.groups, state.firstMonth],
  );

  // Step 3.
  const leftover = useMemo(
    () =>
      leftoverView(preview, {
        pots: data.pots,
        lines: data.lines,
        closes: data.closes,
      }),
    [preview, data.pots, data.lines, data.closes],
  );
  const [choice, setChoice] = useState<"pot" | "carry" | null>(null);
  const [potId, setPotId] = useState<Id | null>(null);
  const [choiceError, setChoiceError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const chosenPotId = potId ?? leftover.pots[0]?.id ?? null;
  const chosenPot = data.pots.find((p) => p.id === chosenPotId) ?? null;
  const potNote =
    choice !== "pot" || !chosenPot
      ? null
      : leftover.toChoose < 0
        ? coverNote(chosenPot, leftover.toChoose, month)
        : potAfterText(chosenPot, leftover.toChoose);

  const runClose = () => {
    let request: ReturnType<typeof closeRequest>;
    try {
      request = closeRequest(leftover.toChoose, choice, chosenPotId);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setChoiceError(message);
      AccessibilityInfo.announceForAccessibility(message);
      return;
    }
    setClosing(true);
    runCloseRequest(month, {
      send: () => closeMonth(month, request),
      show: snackbar.show,
      closed: () => {
        haptic("confirm");
        setDone(true);
      },
      leave: leaving.leave,
      later: leaving.later,
      pin: (on) => onClosing?.(on ? state : null),
      retry: runClose,
      settled: () => setClosing(false),
    });
  };

  const validate = async (
    row: HomeUpcomingRow,
    r: { amount: number; date: IsoDate; accountId: Id },
  ) => {
    await validateDue({
      lineId: row.item.lineId,
      month: row.item.month,
      amount: r.amount,
      accountId: r.accountId,
      date: r.date,
    });
    haptic("confirm");
    snackbar.show({ message: dueValidatedMessage(row.line.name, r.amount) });
  };
  const skip = (row: HomeUpcomingRow) => {
    const body = { lineId: row.item.lineId, month: row.item.month };
    settle(skipDue(body), {
      done: ({ previous }) =>
        snackbar.show({
          message: dueSkippedMessage(row.line.name),
          action: {
            label: C.cancel,
            onPress: () => settle(undoSkip(body, previous)),
          },
        }),
      failed: () => snackbar.show({ message: ERROR_MESSAGES.network }),
    });
  };

  const entering = moved ? stepEntering(direction, reduced) : undefined;
  const last = index === steps.length - 1;
  const remaining = remainingDueText(dueRows.length);

  return (
    <View style={styles.root}>
      <Screen
        onBack={back}
        navIcon={index === 0 ? "close" : "back"}
        titleContent={
          <CloseBarTitle
            title={closeTitle(month)}
            subtitle={stepText(index, steps.length)}
            spoken={spoken}
            done={done}
          />
        }
      >
        <ScreenScrollView ref={scroller} contentContainerStyle={styles.content}>
          <Animated.View
            key={step}
            entering={entering}
            style={styles.step}
            testID="close-step"
          >
            {step === "due" ? (
              <DueStepContent
                rows={dueRows}
                onValidate={setValidating}
                onSkip={skip}
              />
            ) : step === "lines" ? (
              <>
                <StepHeading title={C.steps.lines} body={lines.range} small />
                {unsent ? <UnsentNote text={unsent} retry={retry} /> : null}
                <LinesContent
                  view={lines}
                  expanded={expanded}
                  onExpand={() => setExpanded(true)}
                  onLine={(id) => openLine(id, month)}
                  onUnplanned={() => openLine("unplanned", month)}
                />
              </>
            ) : (
              <LeftoverStepContent
                view={leftover}
                online={online}
                choice={choice}
                potId={chosenPotId}
                potNote={potNote}
                error={choiceError}
                closing={closing}
                onChoice={(value) => {
                  setChoice(value);
                  setChoiceError(null);
                }}
                onPot={setPotId}
              />
            )}
          </Animated.View>
        </ScreenScrollView>
        <CloseStepBar
          last={last}
          closeLabel={closeLabel(month)}
          online={online}
          closing={closing || done}
          remaining={step === "due" ? remaining : null}
          unsent={unsent}
          retry={retry}
          onContinue={() => go(index + 1)}
          onClose={runClose}
        />
      </Screen>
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
    </View>
  );
}

function StepHeading({
  title,
  body,
  small = false,
}: {
  title: string;
  body: string;
  small?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.heading}>
      <Text
        accessibilityRole="header"
        style={[textStyle("titleMedium"), { color: colors.onSurface }]}
      >
        {title}
      </Text>
      <Text
        style={[
          textStyle(small ? "bodySmall" : "bodyMedium"),
          { color: colors.onSurfaceVariant },
        ]}
      >
        {body}
      </Text>
    </View>
  );
}

type RetryAction = {
  label: string;
  loading: boolean;
  onPress: () => void;
} | null;

/**
 * Step 2's _[n] opérations pas encore envoyées seront comptées à l’envoi._,
 * with _Réessayer_ when one of them failed (the sync sheet's action).
 */
function UnsentNote({ text, retry }: { text: string; retry: RetryAction }) {
  const { colors } = useTheme();
  return (
    <View style={styles.unsent}>
      <Text
        accessibilityLiveRegion="polite"
        style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
        testID="close-unsent"
      >
        {text}
      </Text>
      {retry ? (
        <View style={styles.unsentRetry}>
          <Button
            variant="text"
            label={retry.label}
            loading={retry.loading}
            onPress={retry.onPress}
            testID="close-unsent-retry"
          />
        </View>
      ) : null}
    </View>
  );
}

/** Step 1: _Toujours à valider_, each due item with _Pas ce mois-ci_ and _Valider_. */
export function DueStepContent({
  rows,
  onValidate,
  onSkip,
}: {
  rows: HomeUpcomingRow[];
  onValidate: (row: HomeUpcomingRow) => void;
  onSkip: (row: HomeUpcomingRow) => void;
}) {
  return (
    <>
      <StepHeading title={C.steps.due} body={C.dueBody} />
      {rows.map((row) => (
        <View key={row.item.lineId} testID="close-due-row">
          <View style={styles.dueBleed} testID="close-due-bleed">
            <UpcomingRow
              row={{ ...row, view: { ...row.view, validate: false } }}
              onPress={() => onValidate(row)}
              onLongPress={() => onValidate(row)}
              onValidate={() => onValidate(row)}
            />
          </View>
          <View style={styles.dueActions}>
            <Button
              variant="text"
              label={C.skip}
              onPress={() => onSkip(row)}
              testID="close-due-skip"
            />
            <Button
              variant="text"
              label={C.validate}
              onPress={() => onValidate(row)}
              testID="close-due-validate"
            />
          </View>
        </View>
      ))}
    </>
  );
}

/**
 * Step 3: _Reste du mois_ (amount.display, ink, no highlighter), how it's
 * computed, what a previous close already sent, then the choice (or _Rien
 * à reporter._). Offline, the note that the close happens online.
 */
export function LeftoverStepContent({
  view,
  online,
  choice,
  potId,
  potNote,
  error,
  closing,
  onChoice,
  onPot,
}: {
  view: LeftoverView;
  online: boolean;
  choice: "pot" | "carry" | null;
  potId: Id | null;
  potNote: string | null;
  error: string | null;
  closing: boolean;
  onChoice: (value: "pot" | "carry") => void;
  onPot: (id: Id) => void;
}) {
  const theme = useTheme();
  return (
    <>
      <FormError message={online ? null : A.offline} icon="cloud_off" />
      <View accessible accessibilityLabel={view.spoken} style={styles.leftover}>
        <Text
          accessibilityRole="header"
          style={[
            textStyle("labelLarge"),
            { color: theme.colors.onSurfaceVariant },
          ]}
        >
          {C.steps.leftover}
        </Text>
        <Text
          style={[
            amountTextStyle("display", "real"),
            { color: theme.colors.onSurface },
          ]}
          testID="close-leftover"
        >
          {view.text}
        </Text>
      </View>
      <Text
        style={[textStyle("bodyMedium"), { color: theme.colors.onSurface }]}
      >
        {view.explanation}
      </Text>
      {view.already ? (
        <Text
          style={[
            textStyle("bodyMedium"),
            { color: theme.colors.onSurfaceVariant },
          ]}
          testID="close-already"
        >
          {view.already}
        </Text>
      ) : null}
      {view.options.length > 0 ? (
        <LeftoverChoice
          view={view}
          choice={choice}
          potId={potId}
          potNote={potNote}
          error={error}
          disabled={closing}
          onChoice={onChoice}
          onPot={onPot}
          onCreatePot={() => router.push("/pots/new")}
        />
      ) : (
        <Text
          style={[textStyle("titleMedium"), { color: theme.colors.onSurface }]}
          testID="close-nothing"
        >
          {view.title}
        </Text>
      )}
    </>
  );
}

/**
 * The step's bottom button: _Continuer_ (with _Les [n] éléments restants ne
 * seront pas comptés._ under it in step 1), or _Clôturer novembre_ on the
 * last step, disabled offline with _Disponible en ligne_, and while ops are
 * still unsent (their note under it: the close waits for them).
 */
export function CloseStepBar({
  last,
  closeLabel: label,
  online,
  closing,
  remaining,
  unsent = null,
  retry = null,
  onContinue,
  onClose,
}: {
  last: boolean;
  closeLabel: string;
  online: boolean;
  closing: boolean;
  remaining: string | null;
  /** _[n] opérations pas encore envoyées…_, or null when none are. */
  unsent?: string | null;
  /** _Réessayer_ under the waiting button when one of them failed. */
  retry?: RetryAction;
  onContinue: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const note = last ? (online ? unsent : A.online) : remaining;
  const noteId = !last
    ? "close-remaining"
    : online
      ? "close-unsent"
      : "close-online-only";
  return (
    <BottomBar>
      {last ? (
        <Button
          variant="primary"
          label={label}
          fullWidth
          loading={closing}
          disabled={!online || unsent !== null}
          onPress={onClose}
          testID="close-submit"
        />
      ) : (
        <Button
          variant="primary"
          label={C.next}
          fullWidth
          onPress={onContinue}
          testID="close-continue"
        />
      )}
      {note ? (
        <Text
          style={[
            textStyle("bodySmall"),
            styles.center,
            { color: colors.onSurfaceVariant },
          ]}
          testID={noteId}
        >
          {note}
        </Text>
      ) : null}
      {last && online && unsent !== null && retry ? (
        <Button
          variant="text"
          label={retry.label}
          loading={retry.loading}
          onPress={retry.onPress}
          testID="close-bar-retry"
        />
      ) : null}
    </BottomBar>
  );
}

// ---- the closed summary ----

function ClosedSummary({
  state,
  data,
}: {
  state: Extract<CloseScreenState, { kind: "closed" }>;
  data: LocalData;
}) {
  const { close } = state;
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const online = useOnline();
  const snackbar = useSnackbar();
  const [menu, setMenu] = useState(false);
  const [asking, setAsking] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const reopening = useRef(false);
  const view = useMemo(
    () =>
      closedSummaryView(close, {
        pots: data.pots,
        lines: data.lines,
        groups: data.groups,
        carried: data.carried,
        closes: data.closes,
        pendingTransfers: data.pendingTransfers,
        accounts: data.accounts,
        firstMonth: state.firstMonth,
      }),
    [close, data, state.firstMonth],
  );

  // A reopen refused for unsent ops offers the sync sheet's _Réessayer_:
  // the failed rows (or the storage) first, then the queue.
  const sync = useSyncStatus();
  const pending = useRetryPending();
  const retryUnsent = () =>
    pending.retry(
      unsentNote(sync, data.delivery)?.retry ?? {
        failedIds: [],
        storage: false,
      },
    );

  const actions = closedSummaryActions({
    month: close.month,
    reopen: view.reopen,
    online,
    show: snackbar.show,
    setMenu,
    setAsking,
    send: reopenMonth,
    busy: reopening,
    retryUnsent,
  });

  return (
    <View style={styles.root}>
      <Screen
        onBack={leave}
        titleContent={
          <CloseBarTitle
            title={view.title}
            subtitle={view.subtitle}
            spoken={view.subtitle}
          />
        }
        actions={
          <IconButton
            icon="more_vert"
            label={moreActionsLabel(close.month)}
            onPress={() => setMenu(true)}
          />
        }
      >
        <ScreenScrollView contentContainerStyle={styles.content}>
          {view.lateChange ? (
            // Opens Activity on _Ajoutée après clôture_ (decision 1).
            <Pressable
              accessibilityRole="button"
              accessibilityHint={A.lateChangeHint}
              onPress={() => openAfterClose(close)}
              android_ripple={{
                color: withOpacity(
                  theme.colors.onSurface,
                  motion.stateLayer.pressed,
                ),
              }}
              style={styles.late}
              testID="close-late-change"
            >
              <Icon
                name="edit_calendar"
                size={size.iconInline}
                color={theme.colors.onSurfaceVariant}
              />
              <Text
                style={[
                  textStyle("labelSmall"),
                  { color: theme.colors.onSurfaceVariant },
                ]}
              >
                {view.lateChange}
              </Text>
            </Pressable>
          ) : null}
          <View
            accessible
            accessibilityLabel={`${view.leftoverSpoken}${view.choice ? ` ${view.choice}.` : ""}${view.ignored ? ` ${view.ignored}` : ""}`}
            style={styles.summaryLeftover}
          >
            <View style={styles.summaryRow}>
              <Text
                style={[
                  textStyle("labelLarge"),
                  styles.grow,
                  { color: theme.colors.onSurfaceVariant },
                ]}
              >
                {C.steps.leftover}
              </Text>
              <Text
                style={[
                  amountTextStyle("title", "real"),
                  { color: theme.colors.onSurface },
                ]}
                testID="close-summary-leftover"
              >
                {view.leftover}
              </Text>
            </View>
            {view.choice ? (
              <Text
                style={[
                  textStyle("bodyMedium"),
                  { color: theme.colors.onSurfaceVariant },
                ]}
              >
                {view.choice}
              </Text>
            ) : null}
            {view.ignored ? (
              // Its transfer ignored (round 2, item 9): the money wasn't
              // moved; the month and its figures stand.
              <Text
                style={[
                  textStyle("bodySmall"),
                  { color: theme.colors.onSurfaceVariant },
                ]}
                testID="close-summary-ignored"
              >
                {view.ignored}
              </Text>
            ) : null}
          </View>
          <LinesContent
            view={view.lines}
            expanded={expanded}
            onExpand={() => setExpanded(true)}
            onLine={(id) => openLine(id, close.month)}
            onUnplanned={() => openLine("unplanned", close.month)}
          />
        </ScreenScrollView>
      </Screen>
      <OverflowMenu
        open={menu}
        onClose={() => setMenu(false)}
        anchor={[BAR_MENU_ANCHOR, { top: insets.top + size.topAppBarSmall }]}
        groups={[[{ label: view.reopen.label, onPress: actions.menuItem }]]}
      />
      {asking ? (
        <ReopenDialog
          month={close.month}
          onReopen={actions.confirm}
          onCancel={actions.cancel}
        />
      ) : null}
    </View>
  );
}

/**
 * _Rouvrir novembre ?_ / _Tu pourras le clôturer à nouveau. Le reste du mois
 * sera recalculé._ / _Rouvrir_, _Annuler_ (Compose's AlertDialog, its own
 * text buttons).
 */
export function ReopenDialog({
  month,
  onReopen,
  onCancel,
}: {
  month: MonthKey;
  onReopen: () => void;
  onCancel: () => void;
}) {
  const theme = useTheme();
  return (
    <PocketHost style={styles.dialogHost}>
      <AlertDialog
        onDismissRequest={onCancel}
        colors={{ containerColor: theme.colors.surfaceContainerHigh }}
      >
        <AlertDialog.Title>
          <ComposeText>{reopenTitle(month)}</ComposeText>
        </AlertDialog.Title>
        <AlertDialog.Text>
          <ComposeText>{C.reopenBody}</ComposeText>
        </AlertDialog.Text>
        <AlertDialog.ConfirmButton>
          <TextButton onClick={onReopen}>
            <ComposeText>{C.reopen}</ComposeText>
          </TextButton>
        </AlertDialog.ConfirmButton>
        <AlertDialog.DismissButton>
          <TextButton onClick={onCancel}>
            <ComposeText>{C.cancel}</ComposeText>
          </TextButton>
        </AlertDialog.DismissButton>
      </AlertDialog>
    </PocketHost>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1 },
  center: { textAlign: "center" },
  content: {
    paddingHorizontal: space[4],
    paddingBottom: space[6],
    gap: space[3],
  },
  step: { gap: space[3] },
  heading: { gap: space[1], paddingTop: space[2] },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space[3],
  },
  // The row carries its own list inset; bleed it back to the screen edge.
  dueBleed: { marginHorizontal: -space[4] },
  dueActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: space[2],
  },
  leftover: { gap: space[1], paddingTop: space[2] },
  late: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    minHeight: size.touchTarget,
  },
  unsent: { gap: space[1] },
  unsentRetry: { alignItems: "flex-start" },
  summaryLeftover: { gap: space[1] },
  summaryRow: { flexDirection: "row", alignItems: "baseline", gap: space[2] },
  dialogHost: { position: "absolute", width: 1, height: 1 },
});
