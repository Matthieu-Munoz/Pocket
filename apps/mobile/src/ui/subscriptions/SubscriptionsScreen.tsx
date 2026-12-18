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
  type Renewal,
  type Renewals,
  renewalChoices,
  renewals,
  trial,
  withDe,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { BackHandler, StyleSheet, Text, View } from "react-native";
import {
  ForecastBar,
  ForecastPocket,
  style,
  useFutureSave,
} from "../ahead/Forecast";
import { useHideBottomChrome } from "../bars/chrome";
import { COPY } from "../copy";
import { textStyle } from "../fonts";
import { useTodayStore } from "../home/store-data";
import { AmountEntry } from "../objects/AmountEntry";
import { ChoiceStrip } from "../objects/ChoiceStrip";
import { SheetKeypad, useKeypadAmount } from "../objects/SheetKeypad";
import { DayPicker } from "../plan/PlanEditorParts";
import { MoneyInText } from "../pocket/MoneyInText";
import { BottomBar } from "../system/BottomBar";
import { Button } from "../system/Button";
import { FormSheet } from "../system/FormSheet";
import { Screen, ScreenScrollView } from "../system/Screen";
import { SelectField } from "../system/SelectField";
import { StoreGate } from "../system/StoreGate";
import { TextField } from "../system/TextField";
import { useTheme } from "../theme";
import { SUBSCRIPTIONS_SCREEN as S } from "./copy";
import { spokenFrequency } from "./frequency";
import { subscriptionRowTap, subscriptionsBack } from "./row-tap";
import { SubscriptionsEmpty } from "./SubscriptionsEmpty";

/** Abonnements, a view of the Plan tab (`?view=subscriptions`; AP-18). */
export function SubscriptionsScreen({ from }: { from?: string }) {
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
  return <List view={view} from={from} />;
}

function List({ view: v, from }: { view: Renewals; from?: string }) {
  const [selected, select] = useState<number | null>(null);
  const [ids, tryIds] = useState<Id[]>([]);
  const [after, setAfter] = useState(false);
  const [open, expand] = useState<Id | null>(null);
  const [sheet, edit] = useState<"new" | Id | null>(null);
  const { save, busy, error } = useFutureSave();
  const chart = trial(v, ids, after, selected);
  const { tried, soon, later, due } = chart;
  const first = tried[0];
  const one = tried.length === 1;
  const max = Math.max(1, ...v.rows.map((r) => r.barCost));
  const changed = v.rows.find((r) => r.corrected);
  const { pocket } = useTheme();
  const ink = { color: pocket.ink };
  const reset = useCallback(() => {
    tryIds([]);
    setAfter(false);
    select(null);
  }, []);
  useHideBottomChrome("plan", !!first);
  const back = useCallback(() => {
    if (first) reset();
    else if (selected !== null) select(null);
    else if (
      subscriptionsBack({ from, canGoBack: router.canGoBack() }) === "back"
    )
      router.back();
    else router.setParams({ view: "lines", from: undefined });
  }, [first, reset, selected, from]);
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
    const tap = subscriptionRowTap({
      lineId: id,
      from,
      canGoBack: router.canGoBack(),
    });
    if (tap.kind === "back") router.back();
    else router.push({ pathname: "/plan/line/[id]", params: { id: tap.id } });
  }
  function section(title: string, rows: Renewal[], total?: number) {
    return rows.length ? (
      <View style={{ marginTop: space[5] }}>
        <View
          style={[
            style.row,
            { flexWrap: "wrap", justifyContent: "space-between" },
          ]}
        >
          <Text accessibilityRole="header" style={[style.title, ink]}>
            {title}
          </Text>
          {total !== undefined ? (
            <MoneyInText style={[style.money, ink]}>
              {formatMoney(total)}
            </MoneyInText>
          ) : null}
        </View>
        {rows.map((r) => {
          const { line: l } = r;
          const testing = ids.includes(l.id);
          const yearly = l.frequency === "yearly";
          return (
            <ForecastBar
              key={l.id}
              name={l.name}
              hint={r.date}
              icon={r.icon}
              cents={r.next?.amount ?? l.amount}
              suffix={r.frequency}
              spokenSuffix={spokenFrequency(l.frequency)}
              ratio={r.barCost / max}
              outline={testing}
              open={open === l.id}
              onPress={() => expand(open === l.id ? null : l.id)}
            >
              <Text style={[textStyle("bodyLarge"), ink]}>
                <MoneyInText style={textStyle("titleLarge")}>
                  {formatMoney(yearly ? Math.round(l.amount / 12) : r.perYear)}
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
              {yearly ? (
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
                {r.final ? (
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
                        tryIds(
                          testing
                            ? ids.filter((x) => x !== l.id)
                            : [...ids, l.id],
                        );
                        select(null);
                        setAfter(false);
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
                <Button
                  object
                  variant="text"
                  label={C.edit}
                  onPress={() => openLine(l.id)}
                />
              </View>
            </ForecastBar>
          );
        })}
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
        {!first && error}
        {v.rows.length ? (
          <ForecastPocket
            chart={chart}
            index={selected}
            read={select}
            animate={!!first}
            slips={
              changed?.corrected ? (
                <View style={[style.slip, { backgroundColor: pocket.slip }]}>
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
          <Text style={[textStyle("bodyLarge"), ink]}>{S.noneRunning}</Text>
        ) : (
          <SubscriptionsEmpty onAdd={() => edit("new")} />
        )}
        {section(C.until(longDay(v.end)), soon, due)}
        {section(C.later, later)}
        {v.stopped.length ? (
          <View style={{ marginTop: space[5] }}>
            <Text style={[style.title, ink]} accessibilityRole="header">
              {C.stopped}
            </Text>
            {v.stopped.map((r) => (
              <View style={style.row} key={r.line.id}>
                <View style={{ flex: 1 }}>
                  <Text style={[style.label, ink]}>{r.line.name}</Text>
                  <MoneyInText style={[textStyle("bodyMedium"), ink]}>
                    {C.perYear(formatMoney(r.perYear))}
                  </MoneyInText>
                </View>
                <Button
                  variant="text"
                  label={C.resume}
                  onPress={() => save({ kind: "resume", id: r.line.id })}
                />
              </View>
            ))}
          </View>
        ) : null}
      </ScreenScrollView>
      {first ? (
        <BottomBar tray>
          {tried.every((r) => r.next) ? (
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
              onChange={(x) => setAfter(x === "after")}
            />
          ) : null}
          <MoneyInText style={[textStyle("bodyMedium"), ink]}>
            {(after
              ? `${S.leftToPay(
                  formatMoney(
                    tried.reduce((a, r) => a + (r.next?.amount ?? 0), 0),
                  ),
                )} `
              : "") + C.cancelReminder(tried.length)}
          </MoneyInText>
          {error}
          <View style={[style.row, { flexWrap: "wrap" }]}>
            <Button
              object
              variant="primary"
              loading={busy}
              label={C.stopAll(tried.length, first.line.name)}
              onPress={() =>
                save(chart.stop, () => {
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
      {sheet ? (
        <SubscriptionForm view={v} target={sheet} close={() => edit(null)} />
      ) : null}
    </Screen>
  );
}

function SubscriptionForm({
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
        <>
          {error}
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
                if (!amount || !name.trim()) return setTried(true);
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
        </>
      )}
    >
      <View style={{ paddingHorizontal: space[3], gap: space[2] }}>
        <AmountEntry
          text={keys.text}
          label={S.amount}
          supportingText={tried && !amount ? C.missingAmount : keys.helper}
        />
        {row ? (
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
            {yearly ? (
              <SelectField
                label={C.month}
                value={month}
                onChange={setMonth}
                options={Array.from({ length: 12 }, (_, i) => ({
                  value: String(i + 1),
                  label: monthName(i + 1, "long"),
                }))}
              />
            ) : null}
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
