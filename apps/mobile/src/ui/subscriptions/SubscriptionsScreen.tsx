import {
  SUBSCRIPTIONS_COPY as C,
  type Cents,
  formatDayMonth,
  formatMoney,
  formatMonth,
  type Id,
  longDay,
  matchingBills,
  monthName,
  monthOf,
  type RenewalPayment,
  type Renewals,
  renewalChoices,
  renewals,
  type SubscriptionActionKind,
  type SubscriptionStop,
  subscriptionActions,
  subscriptionRowKey,
  toggleSubscriptionTrial,
  trial,
  withDe,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BackHandler,
  type HostInstance,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { revealBar } from "../accounts/RepaymentBar";
import { openActivityHistory } from "../accounts/routes";
import {
  ForecastBar,
  ForecastPocket,
  ring,
  style,
  useFutureSave,
} from "../ahead/Forecast";
import { SaveError, SheetActions } from "../ahead/SheetActions";
import { useHideBottomChrome } from "../bars/chrome";
import { COPY } from "../copy";
import { keepTried } from "../discover/tried";
import { textStyle } from "../fonts";
import { useTodayStore } from "../home/store-data";
import { AmountEntry } from "../objects/AmountEntry";
import { ChoiceStrip } from "../objects/ChoiceStrip";
import { SheetKeypad } from "../objects/SheetKeypad";
import { Unfold } from "../objects/Unfold";
import { useSheetAmount } from "../objects/useSheetAmount";
import { DayPicker } from "../plan/PlanEditorParts";
import { MoneyInText } from "../pocket/MoneyInText";
import { Arrival, Arrive } from "../system/Arrive";
import { BottomBar } from "../system/BottomBar";
import { Button } from "../system/Button";
import { CrossFade, useValueFade } from "../system/CrossFade";
import { FormSheet } from "../system/FormSheet";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { Refreshable } from "../system/Refreshable";
import { Reveal } from "../system/Reveal";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { Screen, ScreenScrollView } from "../system/Screen";
import { SelectField } from "../system/SelectField";
import { StoreGate } from "../system/StoreGate";
import { TextField } from "../system/TextField";
import { useTheme } from "../theme";
import { SUBSCRIPTIONS_SCREEN as S } from "./copy";
import { spokenFrequency } from "./frequency";
import { useRowMenus } from "./row-menu";
import { SubscriptionsEmpty } from "./SubscriptionsEmpty";
import { TrialTray } from "./TrialTray";

/** Abonnements, a view of the Plan tab (`?view=subscriptions`; AP-18). */
export function SubscriptionsScreen({
  open,
}: {
  /** The subscription to arrive on (`&open=<line>`, Accueil's renewal slip). */
  open?: string;
}) {
  useEffect(() => keepTried("subscriptions"), []);
  const { data: view, failed } = useTodayStore(renewals);
  if (!view)
    return (
      <Screen title={C.title} tab="plan">
        <StoreGate
          data={view}
          failed={failed}
          skeleton={<SubscriptionsSkeleton />}
        >
          {() => null}
        </StoreGate>
      </Screen>
    );
  return <List view={view} asked={open} />;
}

type Row = Renewals["rows"][number];

function List({ view: v, asked }: { view: Renewals; asked?: string }) {
  const [selected, select] = useState<number | null>(null);
  const [stop, setStop] = useState<SubscriptionStop | null>(null);
  const ids = stop?.items.map((item) => item.id) ?? [];
  const after = stop?.after ?? false;
  const [open, expand] = useState<string | null>(null);
  const [sheet, edit] = useState<"new" | Id | null>(null);
  const { save, keepPrice, busy, error } = useFutureSave();
  const menus = useRowMenus();
  const scroll = useRef<ScrollViewInstance>(null);
  const rowOf = useRef(new Map<string, HostInstance>());
  /** A row is measured to be scrolled to. */
  const placed = (key: string) => (node: HostInstance | null) => {
    if (node) rowOf.current.set(key, node);
    else rowOf.current.delete(key);
  };
  // Once per arrival: the address forgets it, or coming back would open it
  // again.
  const target = asked ? subscriptionRowKey(v, asked as Id) : null;
  useEffect(() => {
    if (!asked) return;
    router.setParams({ open: undefined });
    if (!target) return;
    expand(target);
    const row = rowOf.current.get(target);
    // Its place is known once drawn; leaving the page forgets it.
    if (row && scroll.current) revealBar(scroll.current, row);
  }, [asked, target]);
  const chart = trial(v, ids, after, selected);
  const { tried, soon, later, due } = chart;
  const first = tried[0];
  const one = tried.length === 1;
  const max = Math.max(1, ...[...soon, ...later].map((r) => r.barCost));
  const changed = v.rows.find((r) => r.corrected);
  /** What is left to pay, then the word that Pocket doesn't cancel. */
  const reminder =
    (after
      ? `${S.leftToPay(
          formatMoney(tried.reduce((a, r) => a + (r.next?.amount ?? 0), 0)),
        )} `
      : "") + C.cancelReminder(tried.length);
  const { pocket } = useTheme();
  const ink = { color: pocket.ink };
  const reset = useCallback(() => {
    setStop(null);
    select(null);
  }, []);
  // The dock is back once the tray has gone down.
  const [tray, setTray] = useState(false);
  if (first && !tray) setTray(true);
  useHideBottomChrome("plan", tray);
  const soonAt = 1;
  const laterAt = soonAt + (soon.length ? soon.length + 1 : 0);
  const stoppedAt = laterAt + (later.length ? later.length + 1 : 0);
  const back = useCallback(() => {
    if (selected !== null) select(null);
    else if (first) reset();
    else router.setParams({ view: "lines" });
  }, [first, reset, selected]);
  useFocusEffect(
    useCallback(() => {
      const listener = BackHandler.addEventListener("hardwareBackPress", () => {
        back();
        return true;
      });
      return () => listener.remove();
    }, [back]),
  );
  function openLine(id: Id) {
    router.push({ pathname: "/plan/line/[id]", params: { id } });
  }
  function act(kind: SubscriptionActionKind, r: Row | RenewalPayment) {
    const { id } = r.line;
    if (kind === "edit") openLine(id);
    else if (kind === "operations") openActivityHistory({ kind: "line", id });
    else if (kind === "price") edit(id);
    else if (kind === "resume") save({ kind: "resume", id });
    else if ("key" in r) {
      setStop(toggleSubscriptionTrial(stop, r));
      select(null);
      expand(null);
    }
  }
  /** What was paid since the first payment, which it opens (PL-76). */
  const history = (r: Row) => (
    <>
      {r.since ? (
        <RingPressable
          ring={ring}
          testID="subscription-payments"
          accessibilityRole="button"
          hitSlop={space[3]}
          onPress={() => act("operations", r)}
          style={styles.history}
        >
          <MoneyInText style={[textStyle("bodyLarge"), ink, styles.shrinks]}>
            {C.paidSince(
              formatMoney(r.paid),
              formatMonth(monthOf(r.since), "long"),
              false,
            )}
          </MoneyInText>
          <Icon
            name="chevron_right"
            size={size.iconInline}
            color={pocket.pencil}
          />
        </RingPressable>
      ) : null}
      {r.previous ? (
        <MoneyInText style={[textStyle("bodyLarge"), ink]}>
          {C.was(formatMoney(r.previous), formatMoney(r.line.amount))}
        </MoneyInText>
      ) : null}
    </>
  );
  function section(
    key: string,
    title: string,
    rows: RenewalPayment[],
    at: number,
    total?: number,
  ) {
    return rows.length ? (
      <View key={key} style={{ marginTop: space[5] }}>
        <Arrive
          index={at}
          style={[
            style.row,
            { flexWrap: "wrap", justifyContent: "space-between" },
          ]}
        >
          <Text accessibilityRole="header" style={[style.title, ink]}>
            {title}
          </Text>
          {total !== undefined ? (
            <CrossFade value={total} align="end">
              <MoneyInText style={[style.money, ink]}>
                {formatMoney(total)}
              </MoneyInText>
            </CrossFade>
          ) : null}
        </Arrive>
        <RowMotion scope={key}>
          {rows.map((r, i) => {
            const { line: l } = r;
            const testing = !r.readOnly && ids.includes(l.id);
            const yearly = l.frequency === "yearly";
            const actions = subscriptionActions(r, testing);
            return (
              <Arrive key={r.key} index={at + 1 + i}>
                <View collapsable={false} ref={placed(r.key)}>
                  <ForecastBar
                    name={l.name}
                    hint={r.date}
                    icon={r.icon}
                    cents={r.next?.amount ?? l.amount}
                    suffix={r.frequency}
                    spokenSuffix={spokenFrequency(l.frequency)}
                    ratio={r.barCost / max}
                    outline={testing}
                    open={open === r.key}
                    onPress={() => expand(open === r.key ? null : r.key)}
                    {...menus(r.key, actions, (kind) => act(kind, r))}
                  >
                    <Text style={[textStyle("bodyLarge"), ink]}>
                      <MoneyInText style={textStyle("titleLarge")}>
                        {formatMoney(
                          yearly ? Math.round(l.amount / 12) : r.perYear,
                        )}
                      </MoneyInText>{" "}
                      {yearly ? C.perMonthAverageAfter : C.perYear("").trim()}
                    </Text>
                    {history(r)}
                    {yearly && !r.readOnly && !r.final ? (
                      <SelectField
                        label={C.warn}
                        disabled={busy}
                        options={renewalChoices.map((c) => ({
                          value: c.value ?? "none",
                          label: c.label,
                        }))}
                        value={l.renewalReminder ?? "none"}
                        onChange={(x) =>
                          save({
                            kind: "remind",
                            id: l.id,
                            value:
                              renewalChoices.find((c) => c.value === x)
                                ?.value ?? null,
                          })
                        }
                      />
                    ) : null}
                    <View style={[style.row, { flexWrap: "wrap" }]}>
                      {actions.map(({ kind, label }, n) =>
                        kind === "operations" ? null : (
                          <Button
                            key={kind}
                            object
                            variant={n ? "text" : "tonal"}
                            label={label}
                            onPress={() => act(kind, r)}
                          />
                        ),
                      )}
                    </View>
                  </ForecastBar>
                </View>
              </Arrive>
            );
          })}
        </RowMotion>
      </View>
    ) : null;
  }
  return (
    <Screen
      title={C.title}
      tab="plan"
      onBack={back}
      onReselectAtTop={back}
      actions={
        v.rows.length || v.stopped.length ? (
          <Button
            object
            bar
            variant="tonal"
            icon="add"
            label={C.newShort}
            accessibilityLabel={C.newTitle}
            onPress={() => edit("new")}
          />
        ) : null
      }
    >
      <Refreshable>
        <ScreenScrollView
          ref={scroll}
          nestedScrollEnabled
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space["1half"],
            paddingBottom: space[6],
          }}
        >
          <SaveError message={first ? "" : error} />
          <Arrival>
            <Arrive index={0}>
              {/* The pocket gives way to a sentence, or comes back, in place. */}
              <RowMotion scope="pocket" own={false}>
                {soon.length || later.length ? (
                  <ForecastPocket
                    key="pocket"
                    chart={chart}
                    index={selected}
                    read={select}
                    tried={`${ids.join()} ${after}`}
                    slips={
                      changed?.corrected ? (
                        <View
                          style={[
                            style.slip,
                            { backgroundColor: pocket.slip },
                            changed.once && styles.wraps,
                          ]}
                        >
                          <View
                            style={changed.once ? styles.grows : { flex: 1 }}
                          >
                            <Text style={[style.label, ink]}>
                              {changed.corrected.amount > changed.line.amount
                                ? C.rose(changed.line.name)
                                : S.fell(changed.line.name)}
                            </Text>
                            <MoneyInText style={[textStyle("bodyMedium"), ink]}>
                              {S.priceOn(
                                formatMoney(changed.corrected.amount),
                                longDay(changed.corrected.date),
                              )}
                            </MoneyInText>
                          </View>
                          {changed.once ? (
                            <Button
                              object
                              variant="text"
                              label={C.justOnce}
                              onPress={() =>
                                changed.once && keepPrice(changed.once)
                              }
                            />
                          ) : null}
                          <Button
                            object
                            variant="tonal"
                            label={C.update}
                            onPress={() =>
                              changed.corrected &&
                              save({
                                kind: "price",
                                id: changed.line.id,
                                from: changed.line.amount,
                                amount: changed.corrected.amount,
                              })
                            }
                          />
                        </View>
                      ) : null
                    }
                  />
                ) : v.stopped.length ? (
                  <Text key="none" style={[textStyle("bodyLarge"), ink]}>
                    {S.noneRunning}
                  </Text>
                ) : (
                  <SubscriptionsEmpty key="empty" onAdd={() => edit("new")} />
                )}
              </RowMotion>
            </Arrive>
            <RowMotion scope="sections">
              {section("soon", C.until(longDay(v.end)), soon, soonAt, due)}
              {section("later", C.later, later, laterAt)}
              {v.stopped.length ? (
                <View key="stopped" style={{ marginTop: space[5] }}>
                  <Arrive index={stoppedAt}>
                    <Text style={[style.title, ink]} accessibilityRole="header">
                      {C.stopped}
                    </Text>
                  </Arrive>
                  <RowMotion scope="stopped">
                    {v.stopped.map((r, i) => {
                      const key = r.line.id;
                      const { hold, menu } = menus(
                        key,
                        subscriptionActions(r),
                        (kind) => act(kind, r),
                      );
                      return (
                        <Arrive index={stoppedAt + 1 + i} key={key}>
                          <View
                            collapsable={false}
                            ref={placed(key)}
                            style={style.row}
                          >
                            <RingPressable
                              ring={ring}
                              testID="stopped-row"
                              accessibilityRole="button"
                              accessibilityState={{ expanded: open === key }}
                              onPress={() => expand(open === key ? null : key)}
                              {...hold}
                              style={styles.stopped}
                            >
                              <Text style={[style.label, ink]}>
                                {r.line.name}
                              </Text>
                              <MoneyInText
                                style={[textStyle("bodyMedium"), ink]}
                              >
                                {C.perYear(formatMoney(r.perYear))}
                              </MoneyInText>
                            </RingPressable>
                            <Button
                              variant="text"
                              flush="end"
                              label={C.resume}
                              onPress={() => act("resume", r)}
                            />
                            {menu}
                          </View>
                          <Unfold open={open === key}>
                            <View style={styles.details}>
                              {history(r)}
                              <View style={style.row}>
                                <Button
                                  object
                                  variant="text"
                                  label={C.edit}
                                  onPress={() => openLine(key)}
                                />
                              </View>
                            </View>
                          </Unfold>
                        </Arrive>
                      );
                    })}
                  </RowMotion>
                </View>
              ) : null}
            </RowMotion>
          </Arrival>
        </ScreenScrollView>
      </Refreshable>
      {tray ? (
        <TrialTray open={!!first} onGone={() => setTray(false)}>
          {first && stop ? (
            <BottomBar tray>
              <Reveal open={tried.every((r) => r.next)} gap={space[2]}>
                <ChoiceStrip
                  value={after ? "after" : "now"}
                  options={[
                    { value: "now", label: C.now },
                    {
                      value: "after",
                      label:
                        one && first.next
                          ? C.afterDate(formatDayMonth(first.next.date))
                          : C.afterNext,
                    },
                  ]}
                  onChange={(x) =>
                    setStop({ ...chart.stop, after: x === "after" })
                  }
                />
              </Reveal>
              <CrossFade value={reminder} quiet>
                <MoneyInText style={[textStyle("bodyMedium"), ink]}>
                  {reminder}
                </MoneyInText>
              </CrossFade>
              <SaveError message={error} gap={space[2]} />
              <View style={[style.row, { flexWrap: "wrap" }]}>
                <Button
                  object
                  variant="primary"
                  loading={busy}
                  label={C.stopAll(tried.length, first.line.name)}
                  onPress={() =>
                    save(stop, () => {
                      reset();
                      expand(null);
                    })
                  }
                />
                <Button
                  object
                  variant="text"
                  label={one ? C.keep : C.keepAll}
                  onPress={reset}
                />
              </View>
            </BottomBar>
          ) : null}
        </TrialTray>
      ) : null}
      {sheet ? (
        <SubscriptionForm view={v} target={sheet} close={() => edit(null)} />
      ) : null}
    </Screen>
  );
}

/** A new subscription or a new price (exported for its submit rule's test). */
export function SubscriptionForm({
  view,
  target,
  close,
}: {
  view: Renewals;
  target: Id | "new";
  close: () => void;
}) {
  const row = view.rows.find((r) => r.line.id === target && !r.final);
  const [from] = useState(row?.line.amount ?? 0);
  const keys = useSheetAmount(row?.line.amount ?? null);
  const amount = keys.cents ?? 0;
  const [name, setName] = useState("");
  const [yearly, annual] = useState(false);
  const [month, setMonth] = useState(view.today.slice(5, 7).replace(/^0/, ""));
  const [day, setDay] = useState("15");
  const [tried, setTried] = useState(false);
  const { save, busy, error } = useFutureSave();
  const matches = matchingBills(view, name);
  /** The sheet's own way out, for the keyboard's _Terminé_ too. */
  const leave = useRef(close);
  const submit = () => {
    if (busy) return;
    // The lock's rule: the button stays on; what is missing shows on its
    // field (Il manque le montant, … le nom).
    if (!amount || !name.trim()) {
      haptic("reject");
      setTried(true);
      return;
    }
    save(
      {
        kind: "new",
        name,
        day: Number(day),
        amount,
        annualMonth: yearly ? Number(month) : null,
      },
      () => leave.current(),
    );
  };
  const delta = row
    ? (amount - row.line.amount) * (row.perYear / row.line.amount)
    : 0;
  const { pocket } = useTheme();
  const ink = { color: pocket.ink };
  const dips = useValueFade(amount);
  return (
    <FormSheet
      cross
      dirty={
        !!name ||
        (target === "new" ? !!keys.text || yearly || day !== "15" : !!delta)
      }
      title={
        target === "new" ? C.newTitle : C.newPrice(withDe(row?.line.name ?? ""))
      }
      onClose={close}
      keypad={(bottomInset) => (
        <SheetKeypad bottomInset={bottomInset} onKey={keys.press} />
      )}
      action={(done) => {
        leave.current = done;
        return (
          <SheetActions error={error}>
            {row ? (
              <Button
                variant="primary"
                label={C.changePrice}
                loading={busy}
                disabled={!amount || !delta}
                onPress={() =>
                  save({ kind: "price", id: row.line.id, from, amount }, done)
                }
              />
            ) : target === "new" ? (
              <Button
                variant="primary"
                label={matches.length ? C.createAnother : C.addToPlan}
                loading={busy}
                onPress={submit}
              />
            ) : null}
          </SheetActions>
        );
      }}
    >
      <View style={{ paddingHorizontal: space[3], gap: space[2] }}>
        <AmountEntry
          {...keys.entry}
          label={S.amount}
          supportingText={tried && !amount ? C.missingAmount : keys.helper}
        />
        {row ? (
          <Animated.View style={dips}>
            <MoneyInText style={[textStyle("bodyLarge"), ink]}>
              {!amount
                ? ""
                : !delta
                  ? C.currentPrice
                  : row.next
                    ? C.fromDate(
                        formatDayMonth(row.next.date),
                        formatMoney(Math.abs(delta)),
                        delta > 0,
                      )
                    : S.perYearChange(formatMoney(Math.abs(delta)), delta > 0)}
            </MoneyInText>
          </Animated.View>
        ) : target === "new" ? (
          <>
            <TextField
              label={C.name}
              placeholder={C.namePlaceholder}
              value={name}
              onChangeText={setName}
              // A bill has the name: which of the two is meant is pressed.
              onSubmit={matches.length ? undefined : submit}
              errorText={
                tried && amount && !name.trim() ? C.missingName : undefined
              }
            />
            {/* The name typed here brings them: they push what follows. */}
            <RowMotion scope="matches" gap={space[2]} own>
              {matches.map((l) => (
                <View key={l.id}>
                  <MoneyInText style={[textStyle("bodyMedium"), ink]}>
                    {l.dueDay == null
                      ? S.inPlanNoDay(formatMoney(l.amount as Cents))
                      : C.inPlan(formatMoney(l.amount as Cents), l.dueDay)}
                  </MoneyInText>
                  <Button
                    variant="tonal"
                    label={C.addHere}
                    disabled={busy}
                    onPress={() => save({ kind: "attach", id: l.id }, close)}
                  />
                </View>
              ))}
            </RowMotion>
            <ChoiceStrip
              value={yearly ? "year" : "month"}
              onChange={(x) => annual(x === "year")}
              options={[
                { value: "month", label: C.monthly },
                { value: "year", label: C.yearly },
              ]}
            />
            <DayPicker
              label={C.day}
              option={C.dayOption}
              value={day}
              disabled={busy}
              onChange={setDay}
            />
            <Reveal open={yearly} gap={space[2]}>
              <SelectField
                label={C.month}
                value={month}
                onChange={setMonth}
                options={Array.from({ length: 12 }, (_, i) => ({
                  value: String(i + 1),
                  label: monthName(i + 1, "long"),
                }))}
              />
            </Reveal>
          </>
        ) : (
          <Text style={[textStyle("bodyLarge"), ink]}>{S.unavailable}</Text>
        )}
      </View>
    </FormSheet>
  );
}
/** Loading (subscriptions.md § States): two blocks for the totals, three skeleton rows. */
function SubscriptionsSkeleton() {
  const { colors } = useTheme();
  const bar = (width: number, height: number) => ({
    width,
    height,
    borderRadius: corner.small,
    backgroundColor: colors.surfaceContainerHigh,
  });
  return (
    <View
      accessible
      accessibilityLabel={COPY.loading}
      style={[styles.content, styles.skeleton]}
    >
      <View style={styles.totals}>
        <View style={bar(220, 40)} />
        <View style={bar(160, 24)} />
      </View>
      <View>
        {[0, 1, 2].map((r) => (
          <View key={r} style={styles.skeletonRow}>
            <View
              style={{
                width: size.avatar,
                height: size.avatar,
                borderRadius: corner.full,
                backgroundColor: colors.surfaceContainerHigh,
              }}
            />
            <View style={styles.skeletonBars}>
              <View style={bar(140, 16)} />
              <View style={bar(200, 14)} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: space[2], paddingBottom: space[8], gap: space[8] },
  totals: {
    paddingHorizontal: space[4],
    alignItems: "flex-start",
    gap: space[1],
  },
  count: { marginTop: space[1] },
  footer: { paddingHorizontal: space[4] },
  skeleton: { flex: 1 },
  skeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    minHeight: size.listTwoLine,
    paddingHorizontal: space[4],
  },
  skeletonBars: { gap: space[2] },
  history: { flexDirection: "row", alignItems: "center", gap: space[1] },
  stopped: {
    flex: 1,
    minHeight: size.touchTarget,
    justifyContent: "center",
  },
  details: { paddingBottom: space[2], gap: space[2] },
  shrinks: { flexShrink: 1 },
  // Two answers: under what they are about where both don't fit.
  wraps: { flexWrap: "wrap", justifyContent: "flex-end" },
  grows: { flexGrow: 1, flexShrink: 1 },
});
