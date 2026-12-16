// Home's sheets (home.md § Interactions):
// - _D’où vient ce chiffre_, the breakdown under the hero: each row taps
//   through to Plan or Activity; the division lines under it.
// - The _Valider_ sheet (patterns § À valider): _Montant réel_ prefilled
//   with the plan on the decimal keyboard, _Prévu : 68 €_ under it, the
//   date, the account, _Compte pour [mois]_ when the date falls in another
//   month; one full-width _Valider_ (D31). Works offline (queued). A
//   pot-paid bill shows its pot (the line's, not changed here) and, as the
//   amount changes, what the pot covers or the shortfall (Phase 4).
// - The move money sheet (pocket-components § Move money sheet): the
//   amount, the sources in two radio groups with what each does, the
//   button naming the whole action. Offline too: a command on the phone's
//   store (`writes.moveMoney`).

import {
  type Account,
  type BreakdownRow,
  type BreakdownView,
  type Cents,
  HOME_COPY,
  type Id,
  type IsoDate,
  type LocalState,
  type MonthInput,
  type MonthKey,
  mayHaveLanded,
  monthInputFor,
  newId,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { useCallback, useRef, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useBundle } from "@/data/local-store";
import { PotAvatar } from "../add/PotAvatar";
import { type PotLookup, potLine, potTone } from "../add/pot-payment";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { FormError } from "../plan/FormError";
import { FormSheet, SheetButton } from "../plan/FormSheet";
import { GroupAvatar } from "../plan/GroupAvatar";
import { writeErrorMessage } from "../plan/useOnline";
import { widenSeparators } from "../pocket/MoneyText";
import { AmountField } from "../system/AmountField";
import { Button } from "../system/Button";
import { DateField } from "../system/DateField";
import { Icon } from "../system/Icon";
import { type CloseSheet, InfoSheet } from "../system/InfoSheet";
import { Pressable } from "../system/Pressable";
import { RadioGroup } from "../system/RadioGroup";
import { SelectField } from "../system/SelectField";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import {
  countsForText,
  type HomeContext,
  type HomeUpcomingRow,
  type MoveTarget,
  moveSheetInput,
  validateDefaults,
} from "./home-model";

// ---- the breakdown ----

export function BreakdownSheet({
  view,
  adjust = false,
  onRow,
  onContributor,
  onMove,
  onAccounts,
  onClose,
}: {
  view: BreakdownView;
  adjust?: boolean;
  onRow: (row: BreakdownRow) => void;
  onContributor?: (id: Id | "unplanned") => void;
  onMove?: (amount: Cents) => void;
  onAccounts?: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  const { contributor, move } = view;
  const afterClose = (close: CloseSheet, action: () => void) =>
    close(() => {
      onClose();
      action();
    });
  return (
    <InfoSheet
      title={view.title}
      onClose={onClose}
      footer={
        view.accounts && onAccounts
          ? (close) => (
              <Button
                variant="primary"
                fullWidth
                label={HOME_COPY.allAccounts}
                onPress={() => afterClose(close, onAccounts)}
              />
            )
          : undefined
      }
    >
      {(close) => (
        <>
          {view.rows.map((row, index) => (
            <BreakdownItem
              key={rowKey(row, index)}
              row={row}
              stacked={stacked}
              initial={adjust && row.key === "remaining"}
              onSelect={(selected) => afterClose(close, () => onRow(selected))}
            />
          ))}
          {[view.perDay, view.week, view.note].map((note) =>
            note ? (
              <Text
                key={note}
                style={[
                  textStyle("bodyMedium"),
                  styles.note,
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {widenSeparators(note, textStyle("bodyMedium"))}
              </Text>
            ) : null,
          )}
          {contributor && onContributor ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={contributor.spoken}
              onPress={() =>
                afterClose(close, () => onContributor(contributor.target))
              }
              style={styles.row}
            >
              <Text
                style={[
                  textStyle("bodyLarge"),
                  styles.shrink,
                  { color: colors.primary },
                ]}
              >
                {widenSeparators(contributor.text, textStyle("bodyLarge"))}
              </Text>
            </Pressable>
          ) : null}
          {move && onMove ? (
            <Button
              variant="text"
              label={HOME_COPY.move}
              onPress={() => afterClose(close, () => onMove(move))}
            />
          ) : null}
        </>
      )}
    </InfoSheet>
  );
}

function rowKey(row: BreakdownRow, index: number) {
  return `${row.key}:${index}:${row.lineId ?? row.accountId ?? ""}`;
}

function BreakdownItem({
  row,
  stacked,
  initial = false,
  nested = false,
  onSelect,
}: {
  row: BreakdownRow;
  stacked: boolean;
  initial?: boolean;
  nested?: boolean;
  onSelect: (row: BreakdownRow) => void;
}) {
  const { colors, pocket } = useTheme();
  const [expanded, setExpanded] = useState(initial);
  const group = Boolean(row.children?.length);
  const link = row.target && (row.target !== "close" || row.month);
  const total = row.key === "left";
  const amount = amountTextStyle(total ? "title" : "body", "real");
  const style = [
    styles.row,
    stacked && styles.stacked,
    total && styles.total,
    (nested || row.detail) && styles.detail,
  ];
  const content = (
    <>
      <Text
        style={[
          textStyle(total || row.subtotal ? "titleMedium" : "bodyLarge"),
          !stacked && styles.rowLabel,
          { color: link ? colors.primary : colors.onSurface },
        ]}
      >
        {row.label}
      </Text>
      <View style={styles.rowAmount}>
        <Text style={[amount, styles.shrink, { color: pocket.ink }]}>
          {widenSeparators(row.text, amount)}
        </Text>
        {group || link ? (
          <Icon
            name={
              group
                ? expanded
                  ? "expand_less"
                  : "expand_more"
                : "chevron_right"
            }
            size={size.iconInline}
            color={colors.onSurfaceVariant}
          />
        ) : null}
      </View>
    </>
  );
  if (!group && !link)
    return (
      <View accessible accessibilityLabel={row.spoken} style={style}>
        {content}
      </View>
    );
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={row.spoken}
        accessibilityState={group ? { expanded } : undefined}
        accessibilityHint={
          row.target === "override"
            ? "Changer pour ce mois seulement"
            : undefined
        }
        onPress={() => (group ? setExpanded((value) => !value) : onSelect(row))}
        android_ripple={{ color: withOpacity(colors.onSurface, 0.1) }}
        style={style}
      >
        {content}
      </Pressable>
      {expanded
        ? row.children?.map((child, index) => (
            <BreakdownItem
              key={rowKey(child, index)}
              nested
              row={child}
              stacked={stacked}
              onSelect={onSelect}
            />
          ))
        : null}
    </>
  );
}

// ---- Valider ----

export type ValidateResult = {
  amount: Cents;
  date: IsoDate;
  accountId: Id;
};

export function ValidateSheet({
  row,
  ctx,
  accounts,
  pots,
  onClose,
  onValidate,
}: {
  row: HomeUpcomingRow;
  ctx: HomeContext;
  accounts: Account[];
  /** What each pot can still cover (`potLookup`), for a pot-paid bill's line. */
  pots: PotLookup;
  onClose: () => void;
  onValidate: (result: ValidateResult) => Promise<void>;
}) {
  const defaults = validateDefaults(row.item, ctx);
  const [amount, setAmount] = useState<Cents | null>(defaults.amount);
  const [parseError, setParseError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState<IsoDate>(defaults.date);
  const open = accounts.filter(
    (a) => a.archivedAt === null && a.kind !== "loan",
  );
  const [accountId, setAccountId] = useState<Id | null>(
    defaults.accountId ?? open[0]?.id ?? null,
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const lastClose = useRef<() => void>(() => {});
  const countsFor = countsForText(row.item, date, ctx);
  const potPayment = defaults.pot
    ? potLine(pots, defaults.pot.id, amount)
    : null;
  const dirty =
    amount !== defaults.amount ||
    date !== defaults.date ||
    accountId !== defaults.accountId;

  const save = async (close: () => void) => {
    if (saving) return;
    lastClose.current = close;
    setFormError(null);
    if (amount === null || amount <= 0) {
      setError(parseError ?? SCHEMA_MESSAGES.amountMissing);
      return;
    }
    if (accountId === null) return;
    setSaving(true);
    try {
      await onValidate({ amount, date, accountId });
      close();
    } catch (e) {
      setFormError(writeErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormSheet
      title={row.view.name}
      dirty={dirty && !saving}
      onClose={onClose}
      action={(close) => (
        <SheetButton
          label={row.view.validateLabel}
          loading={saving}
          onPress={() => void save(close)}
        />
      )}
    >
      <FormError
        message={formError}
        onRetry={() => void save(lastClose.current)}
      />
      <AmountField
        label={HOME_COPY.realAmount}
        value={amount}
        main
        onChange={(cents, err) => {
          setAmount(cents);
          setParseError(err);
          setError(null);
        }}
        errorText={error}
        supportingText={defaults.planned}
      />
      {defaults.pot ? (
        <PotNote
          tone={potTone(defaults.pot.id, ctx.lines, ctx.groups)}
          label={defaults.pot.label}
          line={potPayment}
        />
      ) : null}
      <DateField
        label={HOME_COPY.date}
        value={date}
        max={ctx.today}
        onChange={setDate}
        supportingText={countsFor ?? undefined}
      />
      <SelectField<Id>
        label={HOME_COPY.account}
        value={accountId}
        options={open.map((a) => ({ value: a.id, label: a.name }))}
        onChange={setAccountId}
      />
    </FormSheet>
  );
}

/**
 * A pot-paid bill's pot in the Valider sheet: _Payé avec la poche …_, then
 * what it covers (pencil) or the shortfall (information), live.
 */
function PotNote({
  tone,
  label,
  line,
}: {
  tone: ReturnType<typeof potTone>;
  label: string;
  line: ReturnType<typeof potLine>;
}) {
  const { colors, pocket } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={line ? `${label}. ${line.spoken}` : label}
      accessibilityLiveRegion="polite"
      style={styles.potNote}
    >
      <View style={styles.potNoteRow}>
        <PotAvatar tone={tone} size="chip" />
        <Text
          style={[
            textStyle("bodyMedium"),
            styles.potNoteText,
            { color: colors.onSurface },
          ]}
        >
          {label}
        </Text>
      </View>
      {line ? (
        <View style={styles.potNoteRow}>
          {line.tone === "info" ? (
            <Icon
              name="info"
              size={size.iconInline}
              color={colors.onSurfaceVariant}
            />
          ) : null}
          <Text
            style={[
              textStyle("bodyMedium"),
              styles.potNoteText,
              {
                color:
                  line.tone === "pencil"
                    ? pocket.pencil
                    : colors.onSurfaceVariant,
              },
            ]}
          >
            {widenSeparators(line.text, textStyle("bodyMedium"))}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

// ---- move money ----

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
          supportingText={view.spending.helper}
          options={options(view.spending.rows)}
          value={view.selected}
          onChange={setSelected}
        />
      ) : null}
      {view.savings ? (
        <RadioGroup<Id>
          legend={view.savings.title}
          supportingText={view.savings.helper}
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
  potNote: { gap: space[1], paddingVertical: space[1] },
  potNoteRow: { flexDirection: "row", alignItems: "center", gap: space[2] },
  potNoteText: { flexShrink: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    paddingHorizontal: space[6],
    paddingVertical: space[2],
    gap: space[4],
  },
  stacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    gap: space.half,
  },
  total: { marginTop: space[2] },
  detail: { paddingStart: space[10], minHeight: size.touchTarget },
  rowAmount: {
    flexDirection: "row",
    alignItems: "center",
    maxWidth: "100%",
    gap: space[1],
  },
  shrink: { flexShrink: 1 },
  // Wraps beside its figure (_Dépenses à date fixe et épargne_ at 360 dp).
  // A bare `flex: 1` keeps a long label on one line inside a sheet and pushes
  // the figure off the screen.
  rowLabel: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  note: { paddingHorizontal: space[6], paddingTop: space[2] },
});
