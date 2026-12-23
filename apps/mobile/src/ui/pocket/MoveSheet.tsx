// The move money sheet (pocket-components § Move money sheet). Something is
// missing (_Rattraper 20 €_, _Trouver 52,15 €_): the lines with room as bars
// with their amount, and one tap takes what is missing, or what the line
// has. Nothing is (_Prendre sur une autre ligne_): an amount, the sources in
// two radio groups, a button naming the whole action. Offline too: a command
// on the phone's store (`writes.moveMoney`).
import {
  type Cents,
  formatMoney,
  HOME_COPY,
  type Id,
  type LocalState,
  lineIcon,
  type MonthInput,
  type MonthKey,
  mayHaveLanded,
  monthInputFor,
  monthRowsOf,
  newId,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { useCallback, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useBundle } from "@/data/local-store";
import { textStyle } from "../fonts";
import {
  type HomeContext,
  type MoveTarget,
  moveSheetInput,
} from "../home/home-model";
import { SourceBar } from "../objects";
import { writeErrorMessage } from "../plan/useOnline";
import { AmountField } from "../system/AmountField";
import { FormError } from "../system/FormError";
import { FormSheet, SheetButton } from "../system/FormSheet";
import { haptic } from "../system/haptics";
import { InfoSheet } from "../system/InfoSheet";
import { RadioGroup } from "../system/RadioGroup";
import { useTheme } from "../theme";
import { GroupAvatar } from "./GroupAvatar";
import { widenSeparators } from "./MoneyText";

/**
 * What the sheet sends: the source, the amount and the id of this opening,
 * the same for every try, so the store moves the money once (R2).
 */
export type SheetMove = { id: Id; fromLineId: Id; amount: Cents };

type MoveSheetProps = {
  ctx: HomeContext;
  target: MoveTarget;
  onClose: () => void;
  onMove: (move: SheetMove) => Promise<void>;
  /** The move may have landed (no answer, server error): the sheet closed; reload and say so. */
  onUncertain: (message: string) => void;
};

/**
 * The open move sheet over the store: its month input is built once per
 * change of the store, and only while the sheet is mounted (F2-8: built on
 * every render of Home, it took 55 ms with 10 000 records). A sync gives a
 * new input; the sheet, its typed amount and its picked line stay (Y11).
 */
export function MoveSheetHost({
  month,
  ...props
}: MoveSheetProps & { month: MonthKey }) {
  const build = useCallback(
    (state: LocalState) => monthInputFor(state, month),
    [month],
  );
  const input = useBundle(build);
  return input ? <MoveSheet input={input} {...props} /> : null;
}

export function MoveSheet(props: MoveSheetProps & { input: MonthInput }) {
  return props.target.amount > 0 ? (
    <TakeSheet {...props} />
  ) : (
    <AskSheet {...props} />
  );
}

/** One tap on a line takes what is missing. */
function TakeSheet({
  input,
  ctx,
  target,
  onClose,
  onMove,
  onUncertain,
}: MoveSheetProps & { input: MonthInput }) {
  const [moveId] = useState(newId);
  // Set before the state is rendered: two fast taps take once.
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { view } = moveSheetInput(input, ctx, target);
  const { lines } = monthRowsOf(input, ctx.today);
  const look = (lineId: Id) => {
    const line = ctx.lines.find((l) => l.id === lineId);
    const group = ctx.groups.find((g) => g.id === line?.groupId);
    return {
      icon: line && group ? lineIcon(line, group) : "payments",
      color: group?.color ?? "mimosa",
    };
  };
  /** What is left of the month's plan; a savings line not paid yet is whole. */
  const level = (lineId: Id, room: Cents) => {
    const planned = lines.find((l) => l.lineId === lineId)?.planned ?? room;
    return planned > 0 ? Math.min(1, room / planned) : 1;
  };
  const take = async (
    row: { lineId: Id; take: Cents },
    close: (then?: () => void) => void,
  ) => {
    if (busy.current || row.take <= 0) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      await onMove({ id: moveId, fromLineId: row.lineId, amount: row.take });
    } catch (e) {
      // It may be done: the figures say so, rather than a second try.
      if (mayHaveLanded(e)) {
        close();
        onUncertain(writeErrorMessage(e));
        return;
      }
      busy.current = false;
      setSaving(false);
      haptic("reject");
      setError(writeErrorMessage(e));
      return;
    }
    close();
  };
  const bars = (
    rows: NonNullable<typeof view.spending>["rows"],
    close: (then?: () => void) => void,
  ) => (
    <View style={styles.bars}>
      {rows.map((row) => (
        <SourceBar
          key={row.lineId}
          name={row.name}
          {...look(row.lineId)}
          level={level(row.lineId, row.room)}
          amount={formatMoney(row.room)}
          spoken={row.spoken}
          disabled={saving}
          onPress={() => void take(row, close)}
        />
      ))}
    </View>
  );
  return (
    <InfoSheet cross title={view.title} onClose={onClose}>
      {(close) => (
        <View style={styles.take}>
          <FormError message={error} gap={space[3]} />
          {view.note ? (
            <Subtitle text={view.note} />
          ) : (
            <Subtitle text={view.subtitle} />
          )}
          {view.spending ? bars(view.spending.rows, close) : null}
          {view.savings ? (
            <>
              <SavingsTitle>{view.savings.title}</SavingsTitle>
              {bars(view.savings.rows, close)}
            </>
          ) : null}
        </View>
      )}
    </InfoSheet>
  );
}

function SavingsTitle({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={[
        textStyle("titleSmall"),
        styles.savings,
        { color: colors.onSurface },
      ]}
    >
      {children}
    </Text>
  );
}

/** An amount, a line, then the button that says both. */
function AskSheet({
  input,
  ctx,
  target,
  onClose,
  onMove,
  onUncertain,
}: MoveSheetProps & { input: MonthInput }) {
  const [moveId] = useState(newId);
  const [selected, setSelected] = useState<Id | null>(null);
  const [asked, setAsked] = useState<Cents | null>(target.amount);
  const [parseError, setParseError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const model = moveSheetInput(input, ctx, target, { selected, amount: asked });
  const { view } = model;
  // The line's tile: its group's colour, its own icon (D14.6).
  const groupOf = (lineId: Id) => {
    const line = ctx.lines.find((l) => l.id === lineId);
    const group = ctx.groups.find((g) => g.id === line?.groupId);
    return line && group ? { ...group, icon: lineIcon(line, group) } : null;
  };
  const options = (rows: NonNullable<typeof view.spending>["rows"]) =>
    rows.map((r) => {
      const group = groupOf(r.lineId);
      return {
        value: r.lineId,
        label: r.name,
        trailing: r.text,
        spoken: r.spoken,
        leading: group ? <GroupAvatar group={group} size="row" /> : undefined,
      };
    });

  const save = async (close: () => void) => {
    if (saving) return;
    setFormError(null);
    if (view.amount === null) {
      haptic("reject");
      setError(parseError ?? HOME_COPY.amountRequired);
      return;
    }
    if (view.selected === null) return;
    setSaving(true);
    try {
      await onMove({
        id: moveId,
        fromLineId: view.selected,
        amount: view.amount,
      });
      close();
    } catch (e) {
      // It may be done: the figures say so, rather than a second try.
      if (mayHaveLanded(e)) {
        close();
        onUncertain(writeErrorMessage(e));
      } else {
        // Saved, the sheet leaves as it is: only a failure gives it back.
        setSaving(false);
        haptic("reject");
        setFormError(writeErrorMessage(e));
      }
    }
  };

  return (
    <FormSheet
      title={view.title}
      cross
      dirty={false}
      onClose={onClose}
      action={(close) =>
        view.button ? (
          <SheetButton
            object
            label={view.button}
            loading={saving}
            onPress={() => void save(close)}
          />
        ) : null
      }
    >
      <Subtitle text={view.subtitle} />
      <FormError message={formError} gap={space[3]} />
      <AmountField
        label={HOME_COPY.amount}
        value={view.amount}
        onChange={(cents, err) => {
          setAsked(cents);
          setParseError(err);
          setError(null);
        }}
        errorText={error}
        supportingText={view.helper ?? undefined}
      />
      {view.spending ? (
        <RadioGroup<Id>
          legend={view.spending.title}
          options={options(view.spending.rows)}
          value={view.selected}
          onChange={setSelected}
        />
      ) : null}
      {view.savings ? (
        <RadioGroup<Id>
          legend={view.savings.title}
          options={options(view.savings.rows)}
          value={view.selected}
          onChange={setSelected}
        />
      ) : null}
      {view.note ? <Subtitle text={view.note} /> : null}
    </FormSheet>
  );
}

function Subtitle({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <Text style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}>
      {widenSeparators(text, textStyle("bodyMedium"))}
    </Text>
  );
}

const styles = StyleSheet.create({
  take: { paddingHorizontal: space[4], gap: space[3] },
  bars: { marginVertical: -size.spendingBarGap / 2 },
  savings: { marginTop: space[2] },
});
