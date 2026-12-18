import {
  addMonths,
  type Cents,
  dayOrdinal,
  formatMoney,
  type IsoDate,
  type Line,
  MAX_CENTS,
  type MonthInput,
  type MonthKey,
  planGoal,
  planHistory,
  spokenMoney,
  withDe,
} from "@pocket/shared";
import { corner, type as scale, size, space } from "@pocket/tokens";
import { type ReactNode, useEffect, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { MoneyInText } from "../pocket/MoneyInText";
import { widenSeparators } from "../pocket/MoneyText";
import { groupedAmountText } from "../system/amount";
import { BottomBar } from "../system/BottomBar";
import { Button } from "../system/Button";
import { useFieldFocus } from "../system/field-focus";
import { Icon } from "../system/Icon";
import { PressBase } from "../system/PressBase";
import { RingPressable } from "../system/RingPressable";
import { SelectField } from "../system/SelectField";
import { useAmountText } from "../system/useAmountText";
import { useTheme } from "../theme";
import { euros, monthLabel, stepAmount } from "./board-data";
import { Chevron } from "./Chevron";
import { PLAN_COPY } from "./copy";
import { FieldAnchor } from "./FieldAnchor";

/** _le 1er_ … _le 31_ (RW7, 09-content: day 1 is _1er_). */
const dayOption = (day: number) => `le ${dayOrdinal(day)}`;

/** The line editor's own words (plan.md § Line editor). */
const EDITOR_COPY = {
  more: "Augmenter",
  less: "Diminuer",
  /** The history's last column. */
  planned: "prévu",
  /** _Prévoir 120 €_. */
  plan: (amount: string) => `Prévoir ${amount}`,
  addToPlan: "Ajouter au plan",
  /** _Marge de mars_, _Marge d’avril_. */
  marginOf: (month: string) => `Marge ${withDe(month)}`,
  period: {
    monthly: "par mois",
    weekly: "par semaine",
    yearly: "par an",
    every2: "tous les 2 mois",
    every3: "tous les 3 mois",
    every6: "tous les 6 mois",
  },
  /** _en mars_. */
  inMonth: (month: string) => `en ${month}`,
  /** _, soit 140 € en mars_. */
  soit: (amount: string, month: string) => `, soit ${amount} en ${month}`,
  /** _, et 30 € reportés de février_. */
  carried: (amount: string, month: string) =>
    `, et ${amount} reportés de ${month}`,
  /** _Encore 3 024 € à rembourser, jusqu’en mars 2029_. */
  stillToRepay: (amount: string, until: string) =>
    `Encore ${amount} à rembourser, jusqu’en ${until}`,
  until: (when: string) => `Jusqu’en ${when}`,
} as const;

export function DayPicker({
  value,
  disabled,
  error,
  onChange,
  label = PLAN_COPY.debitedOn,
  option = dayOption,
}: {
  value: string;
  disabled: boolean;
  error?: string;
  onChange: (day: string) => void;
  label?: string;
  /** An option's words: Plan's _le 1er_, Abonnements' _Le 1er_. */
  option?: (day: number) => string;
}) {
  return (
    <SelectField
      label={label}
      value={value || null}
      disabled={disabled}
      errorText={error}
      options={Array.from({ length: 31 }, (_, i) => ({
        label: option(i + 1),
        value: String(i + 1),
      }))}
      onChange={onChange}
    />
  );
}

export function EditorAmount({
  value,
  onChange,
  error,
  disabled,
  steps = false,
  field = "amount",
  label = "Montant en euros",
  allowZero = false,
}: {
  value: Cents | null;
  onChange: (amount: Cents | null, error: string | null) => void;
  error?: string;
  disabled: boolean;
  steps?: boolean;
  field?: string;
  label?: string;
  allowZero?: boolean;
}) {
  return (
    <FieldAnchor name={field}>
      <Entry
        {...{ value, onChange, error, disabled, steps, label, allowZero }}
      />
    </FieldAnchor>
  );
}

function Entry({
  value,
  onChange,
  error,
  disabled,
  steps,
  label,
  allowZero,
}: Parameters<typeof EditorAmount>[0]) {
  const { pocket } = useTheme();
  const [typed, type] = useAmountText(value, onChange, { allowZero });
  const [focus, setFocus] = useState(false);
  const control = useFieldFocus();
  const { fontScale, width } = useWindowDimensions();
  const stack = stacksAt(fontScale);
  // The lock's sizes: the figure's 52, 42 on a narrow phone or past five
  // characters, 30 past seven (the euro sign's own size).
  const fontSize =
    typed.length > 7
      ? scale.amount.path.fontSize
      : width < 360 || typed.length > 5
        ? scale.amount.balanceNarrow.fontSize
        : scale.amount.pocketFigure.fontSize;
  const figure = amountTextStyle("path", "planned");
  return (
    <View style={{ marginBottom: space[2] + space.half }}>
      <View style={[styles.row, styles.entry]}>
        <View
          style={[
            styles.typed,
            {
              maxWidth: steps && !stack ? "66%" : "100%",
              borderColor: focus ? pocket.action : "transparent",
            },
          ]}
        >
          <TextInput
            ref={control}
            accessibilityLabel={label}
            accessibilityHint={error}
            // Grouped live, as read-only amounts are (AP-19); typed back
            // without the spaces.
            value={groupedAmountText(typed)}
            keyboardType="decimal-pad"
            editable={!disabled}
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            placeholder="0"
            placeholderTextColor={pocket.pencilLine}
            onChangeText={(text) => type(text.replace(/[\s\u00a0\u202f]/g, ""))}
            // Android also selects on the next layout. Disarm it on focus
            // so the first digit isn't reselected when the field resizes.
            selectTextOnFocus={!focus}
            style={{
              fontFamily: figure.fontFamily,
              fontSize,
              padding: 0,
              flexShrink: 1,
              minWidth: space[8] + space.half,
              color: pocket.ink,
            }}
          />
          <Text
            accessible={false}
            style={{
              fontFamily: figure.fontFamily,
              fontSize: figure.fontSize,
              color: pocket.ink,
            }}
          >
            {" "}
            €
          </Text>
        </View>
        {steps ? (
          <View style={{ flexDirection: "row", gap: space[1] }}>
            {([-1, 1] as const).map((dir) => {
              const next = stepAmount(value ?? 0, dir);
              return (
                <PressBase
                  key={dir}
                  variant="key"
                  radius={corner.medium}
                  stateLayer={pocket.ink}
                  accessibilityLabel={
                    dir === 1 ? EDITOR_COPY.more : EDITOR_COPY.less
                  }
                  disabled={
                    disabled ||
                    next > MAX_CENTS ||
                    next === (value ?? 0) ||
                    (!allowZero && next === 0)
                  }
                  onPress={() => onChange(next, null)}
                  minTarget={size.touchTarget}
                  objectStyle={[styles.step, { backgroundColor: pocket.field }]}
                >
                  <Icon
                    color={pocket.ink}
                    name={dir === 1 ? "add" : "remove"}
                  />
                </PressBase>
              );
            })}
          </View>
        ) : null}
      </View>
      {error ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[textStyle("bodyMedium"), { color: pocket.ink }]}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function MoreOptions({
  open,
  onOpen,
}: {
  open: boolean;
  onOpen: (open: boolean) => void;
}) {
  const { pocket } = useTheme();
  return (
    <RingPressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={() => onOpen(!open)}
      ring={{ radius: space["1half"] }}
      style={[
        styles.row,
        {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: pocket.divider,
        },
      ]}
    >
      <Text style={[textStyle("titleMedium"), { color: pocket.action }]}>
        {PLAN_COPY.moreOptions}
      </Text>
      <Chevron expanded={open} />
    </RingPressable>
  );
}

export function Meaning({ children }: { children: ReactNode }) {
  const { pocket } = useTheme();
  return (
    <Text
      style={[
        textStyle("bodyLarge"),
        { color: pocket.pencil, marginBottom: space[4] },
      ]}
    >
      {typeof children === "string" ||
      (Array.isArray(children) && children.every((c) => typeof c === "string"))
        ? widenSeparators(
            ([] as string[]).concat(children as string | string[]).join(""),
            textStyle("bodyLarge"),
          )
        : children}
    </Text>
  );
}

export function LineMeaning({
  loanBalance,
  input,
  line,
  today,
  amount,
  planned,
  carried,
  only,
  onSet,
  disabled,
}: {
  loanBalance?: number;
  input: MonthInput;
  line: Line;
  today: IsoDate;
  amount: number;
  planned: number;
  carried: number;
  only: boolean;
  onSet: (value: Cents) => void;
  disabled: boolean;
}) {
  const { pocket, group } = useTheme();
  const { month } = input;
  const period =
    line.frequency === "once"
      ? EDITOR_COPY.inMonth(monthLabel(line.startMonth))
      : EDITOR_COPY.period[line.frequency];
  const history =
    line.kind === "spending" ? planHistory(input, line, today, amount) : null;
  const goal =
    line.kind === "savings" ? planGoal(input, line, today, amount, only) : null;
  const loan = line.loanAccountId
    ? input.accounts.find((a) => a.id === line.loanAccountId)
    : null;
  const loanSentence =
    loan && line.endMonth
      ? (() => {
          const until = `${monthLabel(line.endMonth)} ${line.endMonth.slice(0, 4)}`;
          return loanBalance
            ? EDITOR_COPY.stillToRepay(euros(Math.abs(loanBalance)), until)
            : EDITOR_COPY.until(until);
        })()
      : null;
  const columns = history
    ? [
        ...history.months.map((m) => ({
          label: monthLabel(m.month, true),
          value: m.spent,
        })),
        { label: EDITOR_COPY.planned, value: planned },
      ]
    : [];
  const max = Math.max(1, ...columns.map((c) => c.value));
  const color = group(
    input.groups.find((g) => g.id === line.groupId)?.color ?? "bleuet",
  ).fill;
  const suggestion = goal?.suggestion ?? history?.suggestion;
  return (
    <>
      <Meaning>
        {period}
        {line.frequency === "weekly" && amount
          ? EDITOR_COPY.soit(euros(planned), monthLabel(month))
          : carried
            ? EDITOR_COPY.carried(
                euros(carried),
                monthLabel(addMonths(month, -1)),
              )
            : ""}
      </Meaning>
      {loanSentence ? <Meaning>{loanSentence}</Meaning> : null}
      {history ? (
        <View
          accessible
          accessibilityLabel={columns
            .map((c) => `${c.label} ${spokenMoney(c.value as Cents)}`)
            .join(", ")}
          style={styles.history}
        >
          {columns.map(({ label, value }) => (
            <View key={label} style={styles.column}>
              <MoneyInText
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[
                  amountTextStyle(
                    "small",
                    label === EDITOR_COPY.planned ? "planned" : "real",
                  ),
                  { color: pocket.pencil },
                ]}
              >
                {formatMoney(value as Cents, { centsMode: "euro" })}
              </MoneyInText>
              <View
                style={[
                  styles.bar,
                  {
                    height: Math.max(
                      size.hairline,
                      (columnHeight * value) / max,
                    ),
                  },
                  label === EDITOR_COPY.planned
                    ? {
                        borderWidth: size.hairline,
                        borderStyle: "dashed",
                        borderColor: pocket.pencilLine,
                      }
                    : { backgroundColor: color },
                ]}
              />
              <Text style={[textStyle("bodySmall"), { color: pocket.pencil }]}>
                {label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {goal || history ? (
        <View
          style={[
            styles.row,
            { marginBottom: space[2] + space.half, flexWrap: "wrap" },
          ]}
        >
          <Text
            style={[
              textStyle("bodyLarge"),
              { flexShrink: 1, color: pocket.pencil },
            ]}
          >
            {goal?.sentence ?? history?.sentence}
          </Text>
          {suggestion != null ? (
            <Button
              disabled={disabled}
              variant="text"
              label={goal?.label ?? EDITOR_COPY.plan(euros(suggestion))}
              // Spoken from the cents: the label's U+202F reads the digit
              // groups apart (AS-05). Button doesn't widen it yet (gap).
              accessibilityLabel={
                goal
                  ? undefined
                  : EDITOR_COPY.plan(spokenMoney(suggestion as Cents))
              }
              onPress={() => onSet(suggestion as Cents)}
            />
          ) : null}
        </View>
      ) : null}
    </>
  );
}

export function EditorTray({
  month,
  margin,
  scope,
  saving,
  add,
  onSave,
  onCancel,
}: {
  month: MonthKey;
  margin: number | null;
  scope?: ReactNode;
  saving: boolean;
  add: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  const { pocket } = useTheme();
  const name = monthLabel(month);
  const title = EDITOR_COPY.marginOf(name);
  const [spoken, setSpoken] = useState("");
  useEffect(() => {
    const timer = setTimeout(
      () =>
        setSpoken(
          margin == null ? "" : `${title} ${spokenMoney(margin as Cents)}`,
        ),
      500,
    );
    return () => clearTimeout(timer);
  }, [title, margin]);
  return (
    <BottomBar tray>
      {scope}
      {margin !== null ? (
        <View
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={spoken}
          style={[styles.row, styles.tray]}
        >
          <Text style={[textStyle("bodyLarge"), { color: pocket.ink }]}>
            {title}
          </Text>
          <MoneyInText
            style={[amountTextStyle("title", "planned"), { color: pocket.ink }]}
          >
            {euros(margin, true)}
          </MoneyInText>
        </View>
      ) : null}
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Button
            variant="primary"
            label={add ? EDITOR_COPY.addToPlan : PLAN_COPY.save}
            fullWidth
            loading={saving}
            onPress={onSave}
          />
        </View>
        <Button
          variant="text"
          disabled={saving}
          label={PLAN_COPY.cancel}
          onPress={onCancel}
        />
      </View>
    </BottomBar>
  );
}
/** The history's columns: 54 high at the most (the lock's `.hist`). */
const columnHeight = space[12] + space["1half"];

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space["1half"],
    minHeight: size.touchTarget + space.half,
  },
  entry: { minHeight: space[16], flexWrap: "wrap" },
  typed: {
    flexDirection: "row",
    alignItems: "baseline",
    flexShrink: 1,
    borderBottomWidth: space.half + size.hairline,
  },
  step: {
    width: size.touchTarget - space.half,
    height: size.button,
    alignItems: "center",
    justifyContent: "center",
  },
  history: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: space["1half"],
  },
  column: { flex: 1, alignItems: "center", gap: space[1] },
  bar: {
    width: "100%",
    borderTopLeftRadius: corner.extraSmall,
    borderTopRightRadius: corner.extraSmall,
  },
  tray: { minHeight: space[8] - space.half, flexWrap: "wrap" },
});
