import {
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
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { BackHandler, StyleSheet, Text, TextInput, View } from "react-native";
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
import { useTheme } from "../theme";
import { subscriptionRowTap } from "./row-tap";
import { SubscriptionsEmpty } from "./SubscriptionsEmpty";

export function SubscriptionsScreen({
  from,
  tab = false,
}: {
  from?: string;
  tab?: boolean;
}) {
  const { data: view, failed } = useTodayStore(renewals);
  if (!view)
    return (
      <Screen title="Abonnements">
        <StoreGate
          data={view}
          failed={failed}
          skeleton={<SubscriptionsSkeleton />}
        >
          {() => null}
        </StoreGate>
      </Screen>
    );
  return <List view={view} from={from} tab={tab} />;
}

function List({
  view: v,
  from,
  tab,
}: {
  view: Renewals;
  from?: string;
  tab: boolean;
}) {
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
  useHideBottomChrome("plan", tab && !!first);
  const back = useCallback(() => {
    if (first) reset();
    else if (selected !== null) select(null);
    else if (tab) router.setParams({ view: "lines" });
    else if (router.canGoBack()) router.back();
    else router.replace("/plan");
  }, [first, tab, reset, selected]);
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
              ratio={r.barCost / max}
              outline={testing}
              open={open === l.id}
              onPress={() => expand(open === l.id ? null : l.id)}
            >
              <Text style={[textStyle("bodyLarge"), ink]}>
                <MoneyInText style={textStyle("titleLarge")}>
                  {formatMoney(yearly ? Math.round(l.amount / 12) : r.perYear)}
                </MoneyInText>{" "}
                {yearly ? "par mois en moyenne" : "par an"}
              </Text>
              {r.since ? (
                <Text style={ink}>
                  <MoneyInText>{formatMoney(r.paid)}</MoneyInText> payés depuis{" "}
                  {formatMonth(monthOf(r.since), "long")}
                </Text>
              ) : null}
              {r.previous ? (
                <Text style={ink}>
                  Ancien prix ·{" "}
                  <MoneyInText>{formatMoney(r.previous)}</MoneyInText>
                </Text>
              ) : null}
              {yearly ? (
                <SelectField
                  label="Me prévenir"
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
                    label="Le garder"
                    onPress={() => save({ kind: "resume", id: l.id })}
                  />
                ) : (
                  <>
                    <Button
                      object
                      variant="tonal"
                      label={testing ? "Le garder" : "Tester sans"}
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
                      label="Autre prix"
                      onPress={() => edit(l.id)}
                    />
                  </>
                )}
                <Button
                  object
                  variant="text"
                  label="Modifier"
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
      title="Abonnements"
      tab={tab ? "plan" : undefined}
      onBack={back}
      onReselectAtTop={back}
      actions={
        v.rows.length || v.stopped.length ? (
          <Button
            object
            variant="tonal"
            icon="add"
            label="Nouveau"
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
                      {changed.line.name} a{" "}
                      {changed.corrected.amount > changed.line.amount
                        ? "augmenté"
                        : "baissé"}
                    </Text>
                    <Text style={ink}>
                      <MoneyInText>
                        {formatMoney(changed.corrected.amount)}
                      </MoneyInText>{" "}
                      le {longDay(changed.corrected.date)}
                    </Text>
                  </View>
                  <Button
                    object
                    variant="tonal"
                    label="Mettre à jour"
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
          <Text style={ink}>Aucun abonnement en cours.</Text>
        ) : (
          <SubscriptionsEmpty onAdd={() => edit("new")} />
        )}
        {section(`D’ici au ${longDay(v.end)}`, soon, due)}
        {section("Plus tard", later)}
        {v.stopped.length ? (
          <View style={{ marginTop: space[5] }}>
            <Text style={[style.title, ink]} accessibilityRole="header">
              Arrêtés
            </Text>
            {v.stopped.map((r) => (
              <View style={style.row} key={r.line.id}>
                <View style={{ flex: 1 }}>
                  <Text style={[style.label, ink]}>{r.line.name}</Text>
                  <Text style={ink}>
                    <MoneyInText>{formatMoney(r.perYear)}</MoneyInText> par an
                  </Text>
                </View>
                <Button
                  variant="text"
                  label="Reprendre"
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
                { value: "now", label: "Dès maintenant" },
                {
                  value: "after",
                  label:
                    one && first.next
                      ? `Après le ${formatDayMonth(first.next.date)}`
                      : "Après le prochain",
                },
              ]}
              onChange={(x) => setAfter(x === "after")}
            />
          ) : null}
          <Text style={ink}>
            {after ? (
              <MoneyInText>
                {`${formatMoney(
                  tried.reduce((a, r) => a + (r.next?.amount ?? 0), 0),
                )} restent à payer. `}
              </MoneyInText>
            ) : null}
            Pense à résilier de ton côté.
          </Text>
          {error}
          <View style={[style.row, { flexWrap: "wrap" }]}>
            <Button
              object
              variant="primary"
              loading={busy}
              label={`Arrêter ${one ? first.line.name : `ces ${tried.length}`}`}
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
              label={one ? "Le garder" : "Tout garder"}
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

/** A bill already in the plan, offered for the new subscription. */
function alreadyPlanned(l: ReturnType<typeof matchingBills>[number]): string {
  return `Déjà dans ton plan · ${l.name}, ${formatMoney(l.amount)} le ${l.dueDay}`;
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
        target === "new"
          ? "Nouvel abonnement"
          : `Autre prix · ${row?.line.name ?? ""}`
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
              label="Changer le prix"
              loading={busy}
              disabled={!amount || !delta}
              onPress={() =>
                save({ kind: "price", id: row.line.id, from, amount }, done)
              }
            />
          ) : target === "new" ? (
            <Button
              variant="primary"
              label={
                matches.length ? "Créer un autre abonnement" : "Ajouter au plan"
              }
              loading={busy}
              disabled={!amount || !name.trim()}
              onPress={() =>
                save(
                  {
                    kind: "new",
                    name,
                    day: Number(day),
                    amount,
                    annualMonth: yearly ? Number(month) : null,
                  },
                  done,
                )
              }
            />
          ) : null}
        </>
      )}
    >
      <View style={{ paddingHorizontal: space[3], gap: space[2] }}>
        <AmountEntry
          text={keys.text}
          label="Montant"
          supportingText={keys.helper}
        />
        {row ? (
          <MoneyInText style={ink}>
            {!amount
              ? ""
              : delta
                ? (row.next
                    ? `Dès le ${formatDayMonth(row.next.date)}, `
                    : "") +
                  formatMoney(Math.abs(delta)) +
                  " de " +
                  (delta > 0 ? "plus" : "moins") +
                  " par an"
                : "Le prix actuel"}
          </MoneyInText>
        ) : target === "new" ? (
          <>
            <View style={style.row}>
              <Text style={ink}>Nom</Text>
              <TextInput
                style={[style.input, ink]}
                accessibilityLabel="Nom"
                value={name}
                onChangeText={setName}
              />
            </View>
            {matches.map((l) => (
              <View key={l.id}>
                <MoneyInText style={ink}>{alreadyPlanned(l)}</MoneyInText>
                <Button
                  variant="tonal"
                  label="L’ajouter ici"
                  disabled={busy}
                  onPress={() => save({ kind: "attach", id: l.id }, close)}
                />
              </View>
            ))}
            <ChoiceStrip
              value={yearly ? "year" : "month"}
              onChange={(x) => annual(x === "year")}
              options={[
                { value: "month", label: "Tous les mois" },
                { value: "year", label: "Tous les ans" },
              ]}
            />
            <DayPicker value={day} disabled={busy} onChange={setDay} />
            {yearly ? (
              <SelectField
                label="Mois"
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
          <Text style={ink}>Abonnement indisponible.</Text>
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
