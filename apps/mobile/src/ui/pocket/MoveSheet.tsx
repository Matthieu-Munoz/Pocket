// The move money sheet (pocket-components § Move money sheet): the amount,
// the sources in two radio groups with what each does, the button naming the
// whole action. Offline too: a command on the phone's store
// (`writes.moveMoney`).
import {
  type Cents,
  HOME_COPY,
  type Id,
  type LocalState,
  type MonthInput,
  type MonthKey,
  mayHaveLanded,
  monthInputFor,
  newId,
} from "@pocket/shared";
import { useCallback, useState } from "react";
import { Text } from "react-native";
import { useBundle } from "@/data/local-store";
import { textStyle } from "../fonts";
import {
  type HomeContext,
  type MoveTarget,
  moveSheetInput,
} from "../home/home-model";
import { FormError } from "../plan/FormError";
import { FormSheet, SheetButton } from "../plan/FormSheet";
import { GroupAvatar } from "../plan/GroupAvatar";
import { writeErrorMessage } from "../plan/useOnline";
import { AmountField } from "../system/AmountField";
import { RadioGroup } from "../system/RadioGroup";
import { useTheme } from "../theme";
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

export function MoveSheet({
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
  const groupOf = (lineId: Id) => {
    const line = ctx.lines.find((l) => l.id === lineId);
    return ctx.groups.find((g) => g.id === line?.groupId) ?? null;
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
      } else setFormError(writeErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormSheet
      title={view.title}
      dirty={false}
      onClose={onClose}
      action={(close) =>
        view.button ? (
          <SheetButton
            label={view.button}
            loading={saving}
            onPress={() => void save(close)}
          />
        ) : null
      }
    >
      <Subtitle text={view.subtitle} />
      <FormError message={formError} />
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
