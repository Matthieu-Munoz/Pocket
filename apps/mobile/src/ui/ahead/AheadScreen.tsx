import {
  type Cents,
  capitalize,
  dayOrdinal,
  formatMoney,
  formatMonth,
  lookout,
  type MonthKey,
  monthName,
  monthWord,
  OUTLOOK_COPY,
  type Outlook,
  ofMonth,
  outlook,
  parseIsoDate,
  projectAccount,
  projectLimit,
  projectOptions,
  spokenMoney,
  timelineLabel,
} from "@pocket/shared";
import { corner, motion, objectType, size, space } from "@pocket/tokens";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BackHandler,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { openLineEditor, openNewAccount } from "../accounts/routes";
import { COPY } from "../copy";
import { DiscoveryMouth } from "../discover/DiscoveryMouth";
import { keepTried } from "../discover/tried";
import { stacksAt } from "../font-scale";
import { objectTextStyle, textStyle } from "../fonts";
import { useTodayStore } from "../home/store-data";
import { springFor } from "../motion";
import { AmountEntry } from "../objects/AmountEntry";
import { SheetKeypad } from "../objects/SheetKeypad";
import { Ticket } from "../objects/Ticket";
import { Unfold } from "../objects/Unfold";
import { useSheetAmount } from "../objects/useSheetAmount";
import { boardStyle } from "../plan/board-style";
import { firstArrival } from "../plan/choreography";
import { EmptyState } from "../pocket/EmptyState";
import { MoneyInText } from "../pocket/MoneyInText";
import { sharedMonth } from "../shared-month";
import { Arrival, Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { Chevron } from "../system/Chevron";
import { CrossFade, useValueFade } from "../system/CrossFade";
import { FormSheet } from "../system/FormSheet";
import { haptic } from "../system/haptics";
import { Icon, type SymbolName } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { ScrollPress } from "../system/Pressable";
import { Refreshable } from "../system/Refreshable";
import { Reveal } from "../system/Reveal";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { Screen, ScreenScrollView } from "../system/Screen";
import { SelectMenu } from "../system/SelectMenu";
import { SharedAxis } from "../system/SharedAxis";
import { StoreGate } from "../system/StoreGate";
import { useScreenShown } from "../system/screen-shown";
import { TextField } from "../system/TextField";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import {
  ForecastBar,
  ForecastPocket,
  Reader,
  ring,
  style,
  useFutureSave,
} from "./Forecast";
import { MonthDetails } from "./MonthDetails";
import { aheadToLines, backFromAhead } from "./open-month";
import { SheetActions } from "./SheetActions";
import { takeViewSwitch } from "./view-switch";

/** The one view here: what matters is the side it enters from. */
const inPlace = () => 0 as const;
const SKELETON_ROWS = Array.from({ length: 12 }, (_, i) => `skeleton-${i}`);
export function AheadScreen({ projection }: { projection?: string }) {
  useEffect(() => keepTried("upcoming"), []);
  const { data: view, failed } = useTodayStore(outlook);
  useFocusEffect(
    useCallback(() => {
      const listener = BackHandler.addEventListener("hardwareBackPress", () => {
        backFromAhead();
        return true;
      });
      return () => listener.remove();
    }, []),
  );
  const [sheet, show] = useState<"project" | "spread" | null>(null);
  /** The month a project just saved is in: it opens (HZ-21). */
  const [landed, land] = useState<{ month: MonthKey } | null>(null);
  // A project left for its savings account: back here, its sheet opens again
  // as it was (HZ-20).
  const [draft, keep] = useState<Draft | null>(null);
  const away = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!away.current) return;
      away.current = false;
      show("project");
    }, []),
  );
  return (
    <Screen
      tab="plan"
      title={OUTLOOK_COPY.title}
      onBack={aheadToLines}
      onReselectAtTop={aheadToLines}
      actions={
        view?.kind === "plan" ? (
          <Button
            object
            bar
            variant="tonal"
            icon="add"
            label={OUTLOOK_COPY.project}
            accessibilityLabel={OUTLOOK_COPY.projectTitle}
            onPress={() => {
              keep(null);
              show("project");
            }}
          />
        ) : null
      }
    >
      <StoreGate data={view} failed={failed} skeleton={<AheadSkeleton />}>
        {(view) =>
          view.kind === "empty" ? (
            <Arrival>
              <Arrive index={0} style={styles.root}>
                <EmptyState
                  variant="lock"
                  title={OUTLOOK_COPY.empty}
                  action={
                    <Button
                      variant="tonal"
                      label={OUTLOOK_COPY.openPlan}
                      onPress={aheadToLines}
                    />
                  }
                />
              </Arrive>
            </Arrival>
          ) : (
            <>
              <Year
                view={view}
                projection={projection}
                project={() => {
                  keep(null);
                  show("project");
                }}
                spread={() => show("spread")}
                landed={landed}
              />
              {sheet ? (
                <Project
                  view={view}
                  spread={sheet === "spread"}
                  draft={sheet === "project" ? draft : null}
                  close={() => show(null)}
                  onSaved={(month) => land({ month })}
                  onNewAccount={(left) => {
                    keep(left);
                    away.current = true;
                    show(null);
                    openNewAccount("savings");
                  }}
                />
              ) : null}
            </>
          )
        }
      </StoreGate>
    </Screen>
  );
}
function Year({
  view,
  project,
  spread,
  landed,
  projection,
}: {
  view: Outlook;
  /** _Essayer_, on the discovery slip: _Prévoir un projet_. */
  project: () => void;
  spread: () => void;
  landed: { month: MonthKey } | null;
  projection?: string;
}) {
  const [switched] = useState(takeViewSwitch);
  // Slid in by the switch, it doesn't arrive too, until another tab was chosen.
  const [still, setStill] = useState(!firstArrival(switched));
  const { chosen } = useScreenShown();
  if (still && !chosen) setStill(false);
  const focus = view.projections.find((p) => p.id === projection);
  const initialScroll = useRef(!!focus);
  const { pocket } = useTheme();
  const { short, tight, months, timeline } = view;
  const [index, select] = useState<number | null>(null);
  const [open, setOpen] = useState<MonthKey | null>(focus ? view.from : null);
  const [lineMonth, read] = useState(timeline.current);
  const reduced = useReducedMotion();
  const scroll = useRef<ScrollViewInstance>(null);
  const positions = useRef(new Map<MonthKey, number>());
  const max = Math.max(1, ...months.map((m) => m.margin));
  const changes = months.flatMap((m) => m.tickets);
  const ink = { color: pocket.ink };
  function reveal(month: MonthKey) {
    setOpen(month);
    scroll.current?.scrollTo({
      y: positions.current.get(month) ?? 0,
      animated: !reduced,
    });
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per project saved
  useEffect(() => {
    if (landed) reveal(landed.month);
  }, [landed]);
  return (
    <Arrival ready={!still}>
      <SharedAxis
        at="ahead"
        direction={inPlace}
        enters={switched}
        style={styles.root}
      >
        <Refreshable>
          <ScreenScrollView
            ref={scroll}
            nestedScrollEnabled
            contentContainerStyle={{ paddingTop: space["1half"] }}
          >
            <Arrive index={0} style={styles.gutters}>
              <ForecastPocket
                chart={lookout(view, index)}
                index={index}
                read={(i) => {
                  select(i);
                  read(timeline.current + (i ?? 0));
                }}
                slips={
                  short ? (
                    <View
                      style={[style.slip, { backgroundColor: pocket.slip }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[style.label, ink]}>
                          {OUTLOOK_COPY.tooTight(
                            capitalize(monthWord(short.month)),
                          )}
                        </Text>
                        <MoneyInText style={[textStyle("bodyMedium"), ink]}>
                          {OUTLOOK_COPY.missing(formatMoney(-short.margin))}
                        </MoneyInText>
                      </View>
                      <Button
                        object
                        variant="tonal"
                        label={
                          view.spread ? OUTLOOK_COPY.prepare : OUTLOOK_COPY.see
                        }
                        onPress={() =>
                          view.spread ? spread() : reveal(short.month)
                        }
                      />
                    </View>
                  ) : null
                }
                discovery={(figure) => (
                  <DiscoveryMouth
                    screen="upcoming"
                    onOpen={project}
                    figure={figure}
                  />
                )}
              />
            </Arrive>
            <RowMotion scope="changes">
              {changes.length ? (
                <Arrive key="changes" index={1} style={styles.gutters}>
                  <Text
                    accessibilityRole="header"
                    style={[
                      style.title,
                      ink,
                      { marginTop: space[6], marginBottom: space[3] },
                    ]}
                  >
                    {OUTLOOK_COPY.changes}
                  </Text>
                  <ScrollPress>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={{ marginHorizontal: -space[4] }}
                      contentContainerStyle={{
                        gap: size.objectGap,
                        paddingHorizontal: space[4],
                        paddingVertical: space.half,
                      }}
                    >
                      {/* Right in the strip, which stretches each to the tallest. */}
                      {changes.map((t) => {
                        // With no date, its month in the day's place.
                        const at = t.date && parseIsoDate(t.date);
                        const long = formatMonth(t.month, "long");
                        return (
                          <Ticket
                            key={t.line.id + t.month}
                            view={{
                              name: t.line.name,
                              icon: t.icon,
                              color: t.color,
                              amount: formatMoney(t.amount),
                              spoken: [
                                t.line.name,
                                spokenMoney(t.amount as Cents, {
                                  planned: true,
                                }),
                                at
                                  ? `le ${dayOrdinal(at[2])} ${long}`
                                  : OUTLOOK_COPY.inMonth(long),
                                t.reason,
                              ].join(", "),
                            }}
                            date={
                              at
                                ? {
                                    number: dayOrdinal(at[2]),
                                    small: monthName(at[1], "short"),
                                  }
                                : {
                                    number: null,
                                    small: OUTLOOK_COPY.inMonth(
                                      monthWord(t.month),
                                    ),
                                  }
                            }
                            reason={t.reason}
                            onPress={() => reveal(t.month)}
                          />
                        );
                      })}
                    </ScrollView>
                  </ScrollPress>
                </Arrive>
              ) : null}
            </RowMotion>
            <Arrive
              index={2}
              style={[
                styles.gutters,
                style.row,
                {
                  marginTop: space[5],
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                },
              ]}
            >
              <Text accessibilityRole="header" style={[style.title, ink]}>
                {OUTLOOK_COPY.months}
              </Text>
              {tight.margin >= 0 ? (
                <Text
                  style={[textStyle("bodyMedium"), { color: pocket.pencil }]}
                >
                  {OUTLOOK_COPY.tightest(monthWord(tight.month))}
                </Text>
              ) : null}
            </Arrive>
            {months.map((m, i) => (
              <View
                key={m.month}
                style={styles.gutters}
                onLayout={(e) => {
                  const y = e.nativeEvent.layout.y;
                  positions.current.set(m.month, y);
                  if (initialScroll.current && m.month === view.from) {
                    initialScroll.current = false;
                    scroll.current?.scrollTo({ y, animated: false });
                  }
                }}
              >
                <Arrive index={3 + i}>
                  <ForecastBar
                    name={capitalize(monthWord(m.month))}
                    hint={
                      m.margin < 0
                        ? OUTLOOK_COPY.missing("").trim()
                        : m.tickets.map((t) => t.description).join(", ")
                    }
                    cents={Math.abs(m.margin)}
                    short={m.margin < 0}
                    ratio={Math.max(0, m.margin / max)}
                    open={open === m.month}
                    onPress={() => setOpen(open === m.month ? null : m.month)}
                  >
                    <MonthDetails
                      month={m}
                      projections={view.projections}
                      focus={focus}
                    />
                    <Button
                      object
                      variant="tonal"
                      label={OUTLOOK_COPY.openPlanOf(ofMonth(m.month))}
                      onPress={() => {
                        sharedMonth.set(m.month);
                        aheadToLines();
                      }}
                    />
                  </ForecastBar>
                </Arrive>
              </View>
            ))}
            <Arrive index={3 + months.length} style={styles.gutters}>
              <Timeline timeline={timeline} index={lineMonth} read={read} />
            </Arrive>
          </ScreenScrollView>
        </Refreshable>
      </SharedAxis>
    </Arrival>
  );
}

type TimelineRow = NonNullable<
  Outlook["timeline"]["rows"][number]["children"]
>[number] & { children?: Outlook["timeline"]["rows"][number]["children"] };

const markerSpring = {
  ...springFor(motion.standard.spatialDefault),
  overshootClamping: true,
};
function Timeline({
  timeline: t,
  index,
  read,
}: {
  timeline: Outlook["timeline"];
  index: number;
  read: (i: number) => void;
}) {
  const { pocket, group } = useTheme();
  const [expanded, toggle] = useState<string[]>([]);
  const month = t.months[index] ?? t.now;
  const label = timelineLabel(month, t.now);
  const [choosing, choose] = useState(false);
  const reduced = useReducedMotion();
  const [width, measure] = useState(0);
  const left = useSharedValue(0);
  const step = width / t.months.length;
  useEffect(() => {
    left.value = reduced
      ? step * index
      : withSpring(step * index, markerSpring);
  }, [index, step, reduced, left]);
  const marker = useAnimatedStyle(() => ({
    transform: [{ translateX: left.value }],
  }));
  const ink = { color: pocket.ink };
  // From 130 % font (D14.5) the three columns crushed the names and the
  // amounts: each line is then its name and amount over a full-width strip,
  // and the month reader is its own track above the lines, a still outline
  // marking the month on each strip.
  const stacked = stacksAt(useWindowDimensions().fontScale);
  const outline = {
    width: step,
    height: "100%",
    borderWidth: size.hairline,
    borderRadius: corner.extraSmall,
    borderColor: pocket.action,
  } as const;
  const axis = (
    <View
      style={{
        marginLeft: stacked ? 0 : NAME,
        width: stacked ? "100%" : CELLS,
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
      }}
    >
      {[t.months[0], t.months.at(-1)].map((m) =>
        m ? (
          <Text
            key={m}
            style={[objectTextStyle("caption"), { color: pocket.pencil }]}
          >
            {formatMonth(m, "short")}
          </Text>
        ) : null,
      )}
    </View>
  );
  const reader = (
    <Reader
      label={OUTLOOK_COPY.linesMonth}
      value={label}
      count={t.months.length}
      index={index}
      read={read}
      clear={() => read(t.current)}
      box={
        stacked
          ? {
              width: "100%",
              height: cellHeight,
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderColor: pocket.divider,
            }
          : {
              position: "absolute",
              top: 0,
              bottom: 0,
              left: NAME,
              width: CELLS,
            }
      }
    >
      <Animated.View style={[marker, outline]} />
    </Reader>
  );
  /** A line: its name, a cell a month, its amount in the month read. */
  const line = (r: TimelineRow) => {
    const { lineId } = r;
    const c = r.cells[index];
    const peak = Math.max(
      1,
      ...r.cells.flatMap((p) => [Math.abs(p.actual ?? 0), p.planned ?? 0]),
    );
    const fill = group(r.color).fill;
    const name = (
      <>
        <Icon
          name={r.icon as SymbolName}
          size={size.iconInline}
          color={pocket.ink}
        />
        <Text style={[objectTextStyle("detail"), ink, { flexShrink: 1 }]}>
          {r.name}
        </Text>
      </>
    );
    const nameBox = stacked
      ? { flex: 1, gap: NAME_GAP }
      : { width: NAME, gap: NAME_GAP };
    const nameCell = r.children ? (
      <RingPressable
        key="name"
        ring={ring}
        accessibilityRole="button"
        accessibilityState={{ expanded: expanded.includes(r.id) }}
        testID="ahead-line-name"
        style={[style.row, nameBox]}
        onPress={() =>
          toggle(
            expanded.includes(r.id)
              ? expanded.filter((x) => x !== r.id)
              : [...expanded, r.id],
          )
        }
      >
        {name}
        <View style={{ marginStart: -space[1] }}>
          <Chevron
            open={expanded.includes(r.id)}
            size={size.iconInline}
            color={pocket.ink}
          />
        </View>
      </RingPressable>
    ) : lineId ? (
      <RingPressable
        key="name"
        ring={ring}
        accessibilityRole="button"
        testID="ahead-line-name"
        style={[style.row, nameBox]}
        onPress={() => openLineEditor(lineId, month)}
      >
        {name}
      </RingPressable>
    ) : (
      <View key="name" testID="ahead-line-name" style={[style.row, nameBox]}>
        {name}
      </View>
    );
    const strip = (
      <View
        key="strip"
        testID={stacked ? "ahead-line-strip" : undefined}
        style={{
          width: stacked ? "100%" : CELLS,
          height: cellHeight,
          flexDirection: "row",
          gap: size.hairline,
        }}
        onLayout={(e) => measure(e.nativeEvent.layout.width)}
      >
        {r.cells.map((p, i) => (
          <View key={p.month} style={{ flex: 1, justifyContent: "flex-end" }}>
            {i >= t.current ? (
              <View
                style={{
                  position: "absolute",
                  bottom: 0,
                  width: "100%",
                  height: (cellHeight * (p.planned ?? 0)) / peak,
                  backgroundColor: withOpacity(fill, 0.42),
                }}
              />
            ) : null}
            {i <= t.current ? (
              <View
                style={{
                  height: (cellHeight * Math.abs(p.actual ?? 0)) / peak,
                  backgroundColor: fill,
                }}
              />
            ) : null}
          </View>
        ))}
        {stacked ? (
          <Animated.View
            testID="ahead-line-marker"
            pointerEvents="none"
            style={[marker, outline, { position: "absolute", top: 0, left: 0 }]}
          />
        ) : null}
      </View>
    );
    const amount = (
      <View
        key="amount"
        style={
          stacked
            ? { alignItems: "flex-end", flexShrink: 0 }
            : { width: AMOUNT, alignItems: "flex-end" }
        }
      >
        {/* The month read follows the finger; the line's own change fades. */}
        <CrossFade
          value={r.cells.map((p) => `${p.actual}/${p.planned}`).join()}
          align="end"
          quiet
        >
          <View style={{ alignItems: "flex-end" }}>
            {index <= t.current && c?.actual != null ? (
              <MoneyInText style={[style.label, ink]}>
                {formatMoney(c.actual)}
              </MoneyInText>
            ) : null}
            {index >= t.current &&
            c?.planned != null &&
            c.actual !== c.planned ? (
              <MoneyInText style={[small, { color: pocket.pencil }]}>
                {index === t.current && c.actual != null
                  ? OUTLOOK_COPY.planned(formatMoney(c.planned))
                  : formatMoney(c.planned)}
              </MoneyInText>
            ) : null}
            {c?.actual == null && (index < t.current || c?.planned == null) ? (
              <Text style={[objectTextStyle("detail"), ink]}>—</Text>
            ) : null}
          </View>
        </CrossFade>
      </View>
    );
    const rule = {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: pocket.divider,
    };
    return stacked ? (
      <View
        key={r.id}
        style={[rule, { paddingVertical: space[2], gap: space[1] }]}
      >
        <View style={[style.row, { gap: space[2] }]}>
          {nameCell}
          {amount}
        </View>
        {strip}
      </View>
    ) : (
      <View key={r.id} style={[style.row, { gap: 0 }, rule]}>
        {nameCell}
        {strip}
        {amount}
      </View>
    );
  };
  return (
    <View style={{ marginTop: space[5], paddingBottom: space[6] }}>
      <View
        style={[
          style.row,
          { flexWrap: "wrap", justifyContent: "space-between" },
        ]}
      >
        <Text accessibilityRole="header" style={[style.title, ink]}>
          {OUTLOOK_COPY.byLine}
        </Text>
        {/* The month's words open its list (HZ-17). */}
        <RingPressable
          ring={ring}
          testID="ahead-line-month"
          accessibilityRole="button"
          accessibilityLabel={`${OUTLOOK_COPY.month}, ${label}`}
          hitSlop={space[3]}
          onPress={() => choose(true)}
        >
          <Text style={[style.label, ink]}>{label}</Text>
          <SelectMenu
            open={choosing}
            value={month}
            options={t.months.map((m) => ({
              value: m,
              label: timelineLabel(m, t.now),
            }))}
            onChange={(m) => read(t.months.indexOf(m))}
            onClose={() => choose(false)}
          />
        </RingPressable>
      </View>
      {stacked ? (
        <View style={{ marginTop: space[2] }}>
          {reader}
          {axis}
        </View>
      ) : null}
      <View>
        <RowMotion scope="lines">
          {t.rows.map((r) => (
            <View key={r.id}>
              {line(r)}
              {r.children ? (
                <Unfold open={expanded.includes(r.id)}>
                  <RowMotion scope={r.id}>
                    {r.children.map((child) => (
                      <View key={child.id}>{line(child)}</View>
                    ))}
                  </RowMotion>
                </Unfold>
              ) : null}
            </View>
          ))}
        </RowMotion>
        {stacked ? null : reader}
      </View>
      {stacked ? null : axis}
    </View>
  );
}

/** What is typed for a project, kept while its savings account is made. */
type Draft = { cents: number | null; name: string; target: MonthKey | null };

/** A project, or a bill spread over the months before it (exported for its test). */
export function Project({
  view,
  spread,
  draft = null,
  close,
  onSaved,
  onNewAccount,
}: {
  view: Outlook;
  spread: boolean;
  draft?: Draft | null;
  close: () => void;
  /** Saved: the month it is in. */
  onSaved: (month: MonthKey) => void;
  onNewAccount: (draft: Draft) => void;
}) {
  const proposal = spread ? view.spread : null;
  const keys = useSheetAmount(draft?.cents ?? null);
  const [name, setName] = useState(draft?.name ?? "");
  const [target, setTarget] = useState<MonthKey | null>(draft?.target ?? null);
  const [selected, setAccount] = useState(view.accounts[0]?.id);
  const account = projectAccount(view.accounts, selected);
  const { save, busy, error } = useFutureSave();
  const amount = proposal?.ticket.amount ?? keys.cents ?? 0;
  const choices = projectOptions(view.months, amount);
  const option =
    proposal?.option ?? choices.find((o) => o.month === target) ?? choices[0];
  const i = choices.findIndex((o) => o.month === option?.month);
  // A price that has its answer: the project is tried.
  const answered = !spread && option !== undefined;
  useEffect(() => {
    if (answered) keepTried("project");
  }, [answered]);
  const title = proposal?.ticket.line.name ?? name.trim();
  const { pocket } = useTheme();
  const ink = { color: pocket.ink };
  const lead = !option
    ? undefined
    : spread && proposal
      ? OUTLOOK_COPY.spreadLead(
          formatMoney(option.monthly),
          monthWord(view.from),
          monthWord(proposal.ticket.month),
          formatMoney(amount),
        )
      : OUTLOOK_COPY.projectLead(
          formatMoney(option.monthly),
          monthWord(view.from),
          formatMoney(option.minimum),
        );
  // Each digit typed changes them: they dip where they are.
  const ready = Boolean(account && title && option && (!spread || proposal));
  /** The sheet's own way out, for the keyboard's _Terminé_ too. */
  const leave = useRef(close);
  const submit = () => {
    if (!ready || !account || !option) return;
    const month = proposal?.ticket.month ?? option.month;
    void save(
      {
        kind: "project",
        accountId: account,
        name: title,
        amount,
        month: option.month,
        billId: proposal?.ticket.line.id,
      },
      () => {
        leave.current();
        onSaved(month);
      },
    );
  };
  const leadFade = useValueFade(lead);
  const monthFade = useValueFade(option?.month);
  return (
    <FormSheet
      cross
      dirty={!!name || !!keys.text}
      title={
        spread ? OUTLOOK_COPY.prepareTitle(title) : OUTLOOK_COPY.projectTitle
      }
      onClose={close}
      keypad={
        spread
          ? undefined
          : (bottomInset) => (
              <SheetKeypad bottomInset={bottomInset} onKey={keys.press} />
            )
      }
      action={(done) => {
        leave.current = done;
        return (
          <SheetActions error={error}>
            <Button
              variant="primary"
              label={spread ? OUTLOOK_COPY.spread : OUTLOOK_COPY.addToPlan}
              loading={busy}
              disabled={!ready}
              onPress={submit}
            />
            {spread ? (
              <Button
                variant="text"
                label={OUTLOOK_COPY.later}
                onPress={done}
              />
            ) : null}
          </SheetActions>
        );
      }}
    >
      <View style={{ paddingHorizontal: space[3], gap: space[2] }}>
        {!spread ? (
          <AmountEntry
            label={OUTLOOK_COPY.price}
            {...keys.entry}
            supportingText={keys.helper}
          />
        ) : null}
        <Reveal open={!!option} gap={space[2]}>
          {option ? (
            <View>
              {!spread ? (
                <View style={style.row}>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        objectTextStyle("caption"),
                        { color: pocket.pencil },
                      ]}
                    >
                      {i === 0 ? OUTLOOK_COPY.earliest : OUTLOOK_COPY.ready}
                    </Text>
                    <Animated.View style={monthFade}>
                      <Text
                        accessibilityLiveRegion="polite"
                        style={[style.title, ink]}
                      >
                        {OUTLOOK_COPY.inMonth(
                          formatMonth(option.month, "long"),
                        )}
                      </Text>
                    </Animated.View>
                  </View>
                  <IconButton
                    icon="chevron_left"
                    label={OUTLOOK_COPY.sooner}
                    disabled={i <= 0}
                    onPress={() => setTarget(choices[i - 1]?.month ?? null)}
                  />
                  <IconButton
                    icon="chevron_right"
                    label={OUTLOOK_COPY.later}
                    disabled={i >= choices.length - 1}
                    onPress={() => setTarget(choices[i + 1]?.month ?? null)}
                  />
                </View>
              ) : null}
              <Animated.View style={leadFade}>
                <MoneyInText style={[textStyle("bodyLarge"), ink]}>
                  {lead ?? ""}
                </MoneyInText>
              </Animated.View>
              {spread
                ? option.margins.map((m) => (
                    <MoneyInText style={[style.money, ink]} key={m.month}>
                      {OUTLOOK_COPY.marginOf(
                        ofMonth(m.month),
                        formatMoney(m.margin),
                      )}
                    </MoneyInText>
                  ))
                : null}
            </View>
          ) : null}
        </Reveal>
        <Reveal open={!option && amount > 0} gap={space[2]}>
          <MoneyInText style={[textStyle("bodyLarge"), ink]}>
            {OUTLOOK_COPY.tooMuch(formatMoney(projectLimit(view.months)))}
          </MoneyInText>
        </Reveal>
        <Reveal open={!option && amount <= 0} gap={space[2]}>
          <Text style={[textStyle("bodyLarge"), ink]}>
            {spread ? OUTLOOK_COPY.planChanged : OUTLOOK_COPY.howMuch}
          </Text>
        </Reveal>
        {!spread ? (
          <TextField
            label={OUTLOOK_COPY.name}
            placeholder={OUTLOOK_COPY.namePlaceholder}
            value={name}
            onChangeText={setName}
            onSubmit={submit}
          />
        ) : null}
        {view.accounts.length ? (
          view.accounts.map((a) => (
            <Button
              key={a.id}
              variant={account === a.id ? "tonal" : "text"}
              object
              label={a.name}
              onPress={() => {
                if (account !== a.id) haptic("segmentTick");
                setAccount(a.id);
              }}
            />
          ))
        ) : (
          <Button
            label={OUTLOOK_COPY.addSavingsAccount}
            variant="tonal"
            onPress={() => onNewAccount({ cents: keys.cents, name, target })}
          />
        )}
      </View>
    </FormSheet>
  );
}
/** _sur 12 €_: this month's planned amount beside what is spent. */
/** Ligne par ligne's columns: name, the months' cells, the amount. */
const NAME = "31%";
/** The icon to the name: the lock's `.yn` gap; its chevron sits closer (`-5px`). */
const NAME_GAP = space["1half"];
const CELLS = "42%";
const AMOUNT = "27%";
const cellHeight = space[8];
/** A month's planned amount in the lines: the bars' amount at caption size. */
const small = {
  ...boardStyle.money,
  fontSize: objectType.captionLoose.fontSize,
  lineHeight: objectType.captionLoose.lineHeight,
};

/** 12 skeleton rows (ahead.md § States, Loading): static bars. */
export function AheadSkeleton() {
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
            {bar(size.levelCard - space["1half"], space[4])}
            {bar(size.yearGridColumn, space[4])}
          </View>
          {bar("100%", size.progressBar)}
          {bar(size.tooltipPlainMaxWidth, space[3])}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  // On each part, not around them: a part that opens clips what it holds,
  // and the tickets scroll to the screen's edges.
  gutters: { paddingHorizontal: space[4] },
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
