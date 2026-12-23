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
  type SubscriptionStop,
  toggleSubscriptionTrial,
  trial,
  withDe,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { BackHandler, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import {
  ForecastBar,
  ForecastPocket,
  style,
  useFutureSave,
} from "../ahead/Forecast";
import { SaveError, SheetActions } from "../ahead/SheetActions";
import { useHideBottomChrome } from "../bars/chrome";
import { COPY } from "../copy";
import { textStyle } from "../fonts";
import { useTodayStore } from "../home/store-data";
import { AmountEntry } from "../objects/AmountEntry";
import { ChoiceStrip } from "../objects/ChoiceStrip";
import { SheetKeypad, useKeypadAmount } from "../objects/SheetKeypad";
import { DayPicker } from "../plan/PlanEditorParts";
import { MoneyInText } from "../pocket/MoneyInText";
import { Arrival, Arrive } from "../system/Arrive";
import { BottomBar } from "../system/BottomBar";
import { Button } from "../system/Button";
import { CrossFade, useValueFade } from "../system/CrossFade";
import { FormSheet } from "../system/FormSheet";
import { haptic } from "../system/haptics";
import { Reveal } from "../system/Reveal";
import { RowMotion } from "../system/RowMotion";
import { Screen, ScreenScrollView } from "../system/Screen";
import { SelectField } from "../system/SelectField";
import { StoreGate } from "../system/StoreGate";
import { TextField } from "../system/TextField";
import { useTheme } from "../theme";
import { SUBSCRIPTIONS_SCREEN as S } from "./copy";
import { spokenFrequency } from "./frequency";
import { SubscriptionsEmpty } from "./SubscriptionsEmpty";
import { TrialTray } from "./TrialTray";

/** Abonnements, a view of the Plan tab (`?view=subscriptions`; AP-18). */
export function SubscriptionsScreen() {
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
  return <List view={view} />;
}

function List({ view: v }: { view: Renewals }) {
  const [selected, select] = useState<number | null>(null);
  const [stop, setStop] = useState<SubscriptionStop | null>(null);
  const ids = stop?.items.map((item) => item.id) ?? [];
  const after = stop?.after ?? false;
  const [open, expand] = useState<string | null>(null);
  const [sheet, edit] = useState<"new" | Id | null>(null);
  const { save, busy, error } = useFutureSave();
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
            return (
              <Arrive key={r.key} index={at + 1 + i}>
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
                >
                  <Text style={[textStyle("bodyLarge"), ink]}>
                    <MoneyInText style={textStyle("titleLarge")}>
                      {formatMoney(
                        yearly ? Math.round(l.amount / 12) : r.perYear,
                      )}
                    </MoneyInText>{" "}
                    {yearly ? C.perMonthAverageAfter : C.perYear("").trim()}
                  </Text>
                  {r.since ? (
                    <MoneyInText style={[textStyle("bodyLarge"), ink]}>
                      {C.paidSince(
                        formatMoney(r.paid),
                        formatMonth(monthOf(r.since), "long"),
                        false,
                      )}
                    </MoneyInText>
                  ) : null}
                  {r.previous ? (
                    <MoneyInText style={[textStyle("bodyLarge"), ink]}>
                      {C.was(formatMoney(r.previous), formatMoney(l.amount))}
                    </MoneyInText>
                  ) : null}
                  {yearly && !r.readOnly ? (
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
                            renewalChoices.find((c) => c.value === x)?.value ??
                            null,
                        })
                      }
                    />
                  ) : null}
                  <View style={[style.row, { flexWrap: "wrap" }]}>
                    {r.readOnly ? null : r.final ? (
                      <Button
                        object
                        variant="tonal"
                        label={C.keep}
                        onPress={() => save({ kind: "resume", id: l.id })}
                      />
                    ) : (
                      <>
                        <Button
                          object
                          variant="tonal"
                          label={testing ? C.keep : C.trySkip}
                          onPress={() => {
                            setStop(toggleSubscriptionTrial(stop, r));
                            select(null);
                            expand(null);
                          }}
                        />
                        <Button
                          object
                          variant="text"
                          label={S.otherPrice}
                          onPress={() => edit(l.id)}
                        />
                      </>
                    )}
                    {!r.readOnly ? (
                      <Button
                        object
                        variant="text"
                        label={C.edit}
                        onPress={() => openLine(l.id)}
                      />
                    ) : null}
                  </View>
                </ForecastBar>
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
      <ScreenScrollView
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
                        style={[style.slip, { backgroundColor: pocket.slip }]}
                      >
                        <View style={{ flex: 1 }}>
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
                  {v.stopped.map((r, i) => (
                    <Arrive
                      index={stoppedAt + 1 + i}
                      style={style.row}
                      key={r.line.id}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[style.label, ink]}>{r.line.name}</Text>
                        <MoneyInText style={[textStyle("bodyMedium"), ink]}>
                          {C.perYear(formatMoney(r.perYear))}
                        </MoneyInText>
                      </View>
                      <Button
                        variant="text"
                        flush="end"
                        label={C.resume}
                        onPress={() => save({ kind: "resume", id: r.line.id })}
                      />
                    </Arrive>
                  ))}
                </RowMotion>
              </View>
            ) : null}
          </RowMotion>
        </Arrival>
      </ScreenScrollView>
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
  const keys = useKeypadAmount(row?.line.amount ?? null);
  const amount = keys.cents ?? 0;
  const [name, setName] = useState("");
  const [yearly, annual] = useState(false);
  const [month, setMonth] = useState(view.today.slice(5, 7).replace(/^0/, ""));
  const [day, setDay] = useState("15");
  const [tried, setTried] = useState(false);
  const { save, busy, error } = useFutureSave();
  const matches = matchingBills(view, name);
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
      action={(done) => (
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
              label={matches.length ? S.createAnother : C.addToPlan}
              loading={busy}
              onPress={() => {
                // The lock's rule: the button stays on; what is missing
                // shows on its field (Il manque le montant, … le nom).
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
                  done,
                );
              }}
            />
          ) : null}
        </SheetActions>
      )}
    >
      <View style={{ paddingHorizontal: space[3], gap: space[2] }}>
        <AmountEntry
          text={keys.text}
          filled={keys.filled}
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
});
