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
  ApiError,
  closeSnackbar,
  dueSkippedMessage,
  dueValidatedMessage,
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  type MonthKey,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  BackHandler,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccounts } from "@/data/accounts";
import { useLocalData } from "@/data/local";
import { closeMonth, reopenMonth, skipDue, undoSkip, validateDue } from "@/data/mutations";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { amountTextStyle, textStyle } from "../fonts";
import { potLookup } from "../add/pot-payment";
import { ValidateSheet } from "../home/HomeSheets";
import { UpcomingRow } from "../home/HomeRows";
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
  leftoverView,
  potAfterText,
  remainingDueText,
  reopenTitle,
  stepSpoken,
  stepText,
} from "./close-model";
import {
  CloseBarTitle,
  LeftoverChoice,
  LinesContent,
  stepEntering,
} from "./CloseParts";
import { CLOSE_SCREEN_COPY as C } from "./copy";

/** Back to where the close was opened (Home in most cases). */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

function openLine(lineId: Id | "unplanned", month: MonthKey) {
  router.push({ pathname: "/line/[id]", params: { id: lineId, month } });
}

export function CloseScreen({ month }: { month: string }) {
  const { data } = useLocalData();
  const today = deviceToday();
  const state = useMemo(
    () => closeScreenState(data, month, today),
    [data, month, today],
  );
  return <CloseStateView state={state} data={data} param={month} />;
}

/** The screen for a state (split out so tests can render each one). */
export function CloseStateView({
  state,
  data,
  param,
}: {
  state: CloseScreenState;
  data: LocalData | null;
  param: string;
}) {
  const title = /^\d{4}-\d{2}$/.test(param)
    ? closeTitle(param as MonthKey)
    : C.close;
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
          <EmptyState icon="cloud_off" title={C.online} />
        </Screen>
      );
    case "closed":
      return data ? (
        <ClosedSummary state={state} data={data} />
      ) : null;
    case "open":
      return data ? <CloseFlow state={state} data={data} /> : null;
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
}: {
  state: Extract<CloseScreenState, { kind: "open" }>;
  data: LocalData;
}) {
  const { preview } = state;
  const month = preview.month;
  const theme = useTheme();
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
  const go = (to: number) => {
    direction.value = to > index ? 1 : -1;
    setIndex(to);
  };
  const back = () => (index > 0 ? go(index - 1) : leave());

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  });

  const spoken = stepSpoken(index, steps.length, step);
  useEffect(() => {
    if (direction.value !== 0) AccessibilityInfo.announceForAccessibility(spoken);
  }, [spoken, direction]);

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
  const [done, setDone] = useState(false);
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
    settle(closeMonth(month, request), {
      done: (answer) => {
        haptic("confirm");
        setDone(true);
        snackbar.show({
          message: closeSnackbar(
            month,
            answer.pendingTransfer?.amount ?? null,
          ),
        });
        leave();
      },
      failed: (e) => {
        const retryable =
          !(e instanceof ApiError) ||
          e.code === "network" ||
          e.code === "server";
        snackbar.show({
          message:
            e instanceof ApiError && !retryable
              ? e.message
              : ERROR_MESSAGES.network,
          action: retryable
            ? { label: C.retry, onPress: runClose }
            : undefined,
        });
      },
      always: () => setClosing(false),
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

  const entering = stepEntering(direction, reduced);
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
        <ScreenScrollView contentContainerStyle={styles.content}>
          <Animated.View key={step} entering={entering} style={styles.step}>
            {step === "due" ? (
              <>
                <StepHeading title={C.steps.due} body={C.dueBody} />
                {dueRows.map((row) => (
                  <View key={row.item.lineId} testID="close-due-row">
                    <UpcomingRow
                      row={{ ...row, view: { ...row.view, validate: false } }}
                      onPress={() => setValidating(row)}
                      onLongPress={() => setValidating(row)}
                      onValidate={() => setValidating(row)}
                    />
                    <View style={styles.dueActions}>
                      <Button
                        variant="text"
                        label={C.skip}
                        onPress={() => skip(row)}
                      />
                      <Button
                        variant="text"
                        label={C.validate}
                        onPress={() => setValidating(row)}
                      />
                    </View>
                  </View>
                ))}
              </>
            ) : step === "lines" ? (
              <>
                <StepHeading title={C.steps.lines} body={lines.range} small />
                <LinesContent
                  view={lines}
                  expanded={expanded}
                  onExpand={() => setExpanded(true)}
                  onLine={(id) => openLine(id, month)}
                  onUnplanned={() => openLine("unplanned", month)}
                />
              </>
            ) : (
              <>
                <FormError
                  message={online ? null : C.offline}
                  icon="cloud_off"
                />
                <View
                  accessible
                  accessibilityLabel={leftover.spoken}
                  style={styles.leftover}
                >
                  <Text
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
                    {leftover.text}
                  </Text>
                </View>
                <Text
                  style={[
                    textStyle("bodyMedium"),
                    { color: theme.colors.onSurface },
                  ]}
                >
                  {leftover.explanation}
                </Text>
                {leftover.already ? (
                  <Text
                    style={[
                      textStyle("bodyMedium"),
                      { color: theme.colors.onSurfaceVariant },
                    ]}
                    testID="close-already"
                  >
                    {leftover.already}
                  </Text>
                ) : null}
                {leftover.options.length > 0 ? (
                  <LeftoverChoice
                    view={leftover}
                    choice={choice}
                    potId={chosenPotId}
                    potNote={potNote}
                    error={choiceError}
                    disabled={closing}
                    onChoice={(value) => {
                      setChoice(value);
                      setChoiceError(null);
                    }}
                    onPot={setPotId}
                    onCreatePot={() => router.push("/pots/new")}
                  />
                ) : (
                  <Text
                    style={[
                      textStyle("titleMedium"),
                      { color: theme.colors.onSurface },
                    ]}
                  >
                    {leftover.title}
                  </Text>
                )}
              </>
            )}
          </Animated.View>
        </ScreenScrollView>
        <BottomBar>
          {last ? (
            <>
              <Button
                variant="primary"
                label={closeLabel(month)}
                fullWidth
                loading={closing}
                disabled={!online}
                onPress={runClose}
                testID="close-submit"
              />
              {online ? null : (
                <Text
                  style={[
                    textStyle("bodySmall"),
                    styles.center,
                    { color: theme.colors.onSurfaceVariant },
                  ]}
                  testID="close-online-only"
                >
                  {C.online}
                </Text>
              )}
            </>
          ) : (
            <>
              <Button
                variant="primary"
                label={C.continue}
                fullWidth
                onPress={() => go(index + 1)}
                testID="close-continue"
              />
              {step === "due" && remaining ? (
                <Text
                  style={[
                    textStyle("bodySmall"),
                    styles.center,
                    { color: theme.colors.onSurfaceVariant },
                  ]}
                >
                  {remaining}
                </Text>
              ) : null}
            </>
          )}
        </BottomBar>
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
        firstMonth: state.firstMonth,
      }),
    [close, data, state.firstMonth],
  );

  const reopen = () => {
    setAsking(false);
    if (!online) {
      snackbar.show({ message: C.online });
      return;
    }
    if (reopening.current) return;
    reopening.current = true;
    settle(reopenMonth(close.month), {
      failed: (e) =>
        snackbar.show({
          message:
            e instanceof ApiError && e.code !== "network" && e.code !== "server"
              ? e.message
              : ERROR_MESSAGES.network,
        }),
      always: () => {
        reopening.current = false;
      },
    });
  };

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
            label={C.moreActions}
            onPress={() => setMenu(true)}
          />
        }
      >
        <ScreenScrollView contentContainerStyle={styles.content}>
          {view.lateChange ? (
            <View style={styles.late} testID="close-late-change">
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
            </View>
          ) : null}
          <View
            accessible
            accessibilityLabel={`${view.leftoverSpoken}${view.choice ? ` ${view.choice}.` : ""}`}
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
        groups={[
          [
            {
              label: view.reopen.label,
              onPress: () => {
                setMenu(false);
                if (view.reopen.blockedBy)
                  snackbar.show({ message: view.reopen.label });
                else setAsking(true);
              },
            },
          ],
        ]}
      />
      {asking ? (
        <PocketHost style={styles.dialogHost}>
          <AlertDialog
            onDismissRequest={() => setAsking(false)}
            colors={{ containerColor: theme.colors.surfaceContainerHigh }}
          >
            <AlertDialog.Title>
              <ComposeText>{reopenTitle(close.month)}</ComposeText>
            </AlertDialog.Title>
            <AlertDialog.Text>
              <ComposeText>{C.reopenBody}</ComposeText>
            </AlertDialog.Text>
            <AlertDialog.ConfirmButton>
              <TextButton onClick={reopen}>
                <ComposeText>{C.reopen}</ComposeText>
              </TextButton>
            </AlertDialog.ConfirmButton>
            <AlertDialog.DismissButton>
              <TextButton onClick={() => setAsking(false)}>
                <ComposeText>{C.cancel}</ComposeText>
              </TextButton>
            </AlertDialog.DismissButton>
          </AlertDialog>
        </PocketHost>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1 },
  center: { textAlign: "center" },
  content: { paddingHorizontal: space[4], paddingBottom: space[6], gap: space[3] },
  step: { gap: space[3] },
  heading: { gap: space[1], paddingTop: space[2] },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space[3],
  },
  dueActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: space[2],
  },
  leftover: { gap: space[1], paddingTop: space[2] },
  late: { flexDirection: "row", alignItems: "center", gap: space[1] },
  summaryLeftover: { gap: space[1] },
  summaryRow: { flexDirection: "row", alignItems: "baseline", gap: space[2] },
  dialogHost: { position: "absolute", width: 1, height: 1 },
});
