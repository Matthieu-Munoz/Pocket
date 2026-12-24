import {
  addMonths,
  budgetMonthOf,
  type Cents,
  dayOrdinal,
  formatMoney,
  type IsoDate,
  type Line,
  MAX_CENTS,
  type MonthInput,
  type MonthKey,
  monthWords,
  planGoal,
  planHistory,
  plannedIn,
  spokenMoney,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { type ReactNode, useEffect, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { MoneyInText } from "../pocket/MoneyInText";
import { widenSeparators } from "../pocket/MoneyText";
import { BottomBar } from "../system/BottomBar";
import { Button } from "../system/Button";
import { Chevron } from "../system/Chevron";
import { EntryAmountField } from "../system/EntryAmountField";
import { Icon } from "../system/Icon";
import { PressBase } from "../system/PressBase";
import { RingPressable } from "../system/RingPressable";
import { SelectField } from "../system/SelectField";
import { readTypedAmount } from "../system/typed-amount";
import { useAmountText } from "../system/useAmountText";
import { useTheme } from "../theme";
import { euros, monthLabel, stepAmount } from "./board-data";
import { EDITOR_COPY, PLAN_COPY } from "./copy";
import { FieldAnchor } from "./FieldAnchor";
import { useHeldSteps } from "./held-steps";

/** _le 1er_ … _le 31_ (RW7, 09-content: day 1 is _1er_). */
const dayOption = (day: number) => `le ${dayOrdinal(day)}`;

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
  label = EDITOR_COPY.amountInEuros,
  allowZero = false,
  onNext,
  autoFocus,
}: {
  value: Cents | null;
  onChange: (amount: Cents | null, error: string | null) => void;
  error?: string;
  disabled: boolean;
  steps?: boolean;
  field?: string;
  label?: string;
  allowZero?: boolean;
  /** Goes to the next field (`useFieldChain`). */
  onNext?: () => void;
  /** The first empty field of a new object. */
  autoFocus?: boolean;
}) {
  return (
    <FieldAnchor name={field}>
      <Entry
        {...{
          value,
          onChange,
          error,
          disabled,
          steps,
          label,
          allowZero,
          onNext,
          autoFocus,
        }}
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
  onNext,
  autoFocus,
}: Parameters<typeof EditorAmount>[0]) {
  const [typed, type, { refused, refuse }] = useAmountText(value, onChange, {
    allowZero,
  });
  // A refused paste leaves the amount on screen, worth nothing to the form: a
  // step goes on from it.
  const kept = refused ? readTypedAmount(typed, { allowZero }) : null;
  const from = value ?? (kept && "cents" in kept ? kept.cents : null) ?? 0;
  const stack = stacksAt(useWindowDimensions().fontScale);
  return (
    <View style={{ marginBottom: space[2] + space.half }}>
      <EntryAmountField
        label={label ?? EDITOR_COPY.amountInEuros}
        text={typed}
        onChangeText={type}
        refused={refused}
        onRefused={refuse}
        error={error}
        disabled={disabled}
        onNext={onNext}
        autoFocus={autoFocus}
        maxWidth={steps && !stack ? "66%" : "100%"}
        beside={
          steps ? (
            <View style={{ flexDirection: "row", gap: space[1] }}>
              {([-1, 1] as const).map((dir) => {
                const next = stepAmount(from, dir);
                return (
                  <Step
                    key={dir}
                    dir={dir}
                    can={
                      !disabled &&
                      next <= MAX_CENTS &&
                      next !== from &&
                      (allowZero || next !== 0)
                    }
                    onStep={() => onChange(next, null)}
                  />
                );
              })}
            </View>
          ) : null
        }
      />
    </View>
  );
}

/** − or +: a press is one step, held it goes on (PL-40). */
function Step({
  dir,
  can,
  onStep,
}: {
  dir: 1 | -1;
  can: boolean;
  onStep: () => void;
}) {
  const { pocket } = useTheme();
  const held = useHeldSteps(onStep, can);
  return (
    // A press down has no "up" of its own to stop on (`PressBase`).
    <View onTouchEnd={held.stop} onTouchCancel={held.stop}>
      <PressBase
        variant="key"
        radius={corner.medium}
        stateLayer={pocket.ink}
        accessibilityLabel={dir === 1 ? EDITOR_COPY.more : EDITOR_COPY.less}
        disabled={!can}
        onPress={onStep}
        onLongPress={held.start}
        minTarget={size.touchTarget}
        objectStyle={[styles.step, { backgroundColor: pocket.field }]}
      >
        <Icon color={pocket.ink} name={dir === 1 ? "add" : "remove"} />
      </PressBase>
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
  const { colors, pocket } = useTheme();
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
      <Chevron open={open} color={colors.onSurfaceVariant} />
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
  onMonth,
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
  /** A past month's column pressed: its operations. Absent on a new line. */
  onMonth?: (month: MonthKey) => void;
  disabled: boolean;
}) {
  const { pocket, group } = useTheme();
  const { month } = input;
  const period =
    line.frequency === "once"
      ? EDITOR_COPY.inMonth(monthLabel(line.startMonth))
      : EDITOR_COPY.period[line.frequency];
  const specificPayment =
    line.instalmentCount &&
    line.frequency === "monthly" &&
    amount !== planned &&
    plannedIn(line, month, input);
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
          month: m.month as MonthKey | null,
        })),
        { label: EDITOR_COPY.planned, value: planned, month: null },
      ]
    : [];
  const max = Math.max(1, ...columns.map((c) => c.value));
  const say = (c: (typeof columns)[number]) =>
    `${c.label} ${spokenMoney(c.value as Cents)}`;
  const color = group(
    input.groups.find((g) => g.id === line.groupId)?.color ?? "bleuet",
  ).fill;
  const suggestion = goal?.suggestion ?? history?.suggestion;
  return (
    <>
      <Meaning>
        {specificPayment
          ? `${period}, ${euros(planned)} ${EDITOR_COPY.inMonth(monthWords(month, budgetMonthOf(today, input.rules)))}`
          : period}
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
        // Pressed one by one, said one by one; else one figure.
        <View
          accessible={!onMonth}
          accessibilityLabel={onMonth ? undefined : columns.map(say).join(", ")}
          style={styles.history}
        >
          {columns.map((column) => {
            const { label, value, month: past } = column;
            const drawn = (
              <>
                <MoneyInText
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[
                    amountTextStyle("small", past ? "real" : "planned"),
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
                    past
                      ? { backgroundColor: color }
                      : {
                          borderWidth: size.hairline,
                          borderStyle: "dashed",
                          borderColor: pocket.pencilLine,
                        },
                  ]}
                />
                <Text
                  style={[textStyle("bodySmall"), { color: pocket.pencil }]}
                >
                  {label}
                </Text>
              </>
            );
            return onMonth && past ? (
              <RingPressable
                key={label}
                accessibilityRole="button"
                accessibilityLabel={say(column)}
                ring={{ radius: corner.small }}
                onPress={() => onMonth(past)}
                style={[styles.column, styles.pressed]}
              >
                {drawn}
              </RingPressable>
            ) : (
              <View
                key={label}
                accessible={!!onMonth}
                accessibilityLabel={onMonth ? say(column) : undefined}
                style={styles.column}
              >
                {drawn}
              </View>
            );
          })}
        </View>
      ) : null}
      {goal || history ? (
        <View
          style={[
            styles.row,
            // The lock's `.lv2 .row`: 44 high, 10 before what follows.
            {
              minHeight: size.touchTarget - space[1],
              marginBottom: space[2] + space.half,
              flexWrap: "wrap",
            },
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
              flush="end"
              style={styles.suggestion}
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
          flush="end"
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
  // At the row's end, on a line of its own too.
  suggestion: { marginStart: "auto" },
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
  // A month with little spent is low: it is still pressed as easily.
  pressed: { minHeight: size.touchTarget, justifyContent: "flex-end" },
  bar: {
    width: "100%",
    borderTopLeftRadius: corner.extraSmall,
    borderTopRightRadius: corner.extraSmall,
  },
  tray: { minHeight: space[8] - space.half, flexWrap: "wrap" },
});
