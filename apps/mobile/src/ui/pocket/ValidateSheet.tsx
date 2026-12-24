// The _Valider_ sheet (patterns § À valider): _Montant de la facture_, filled
// in with the plan over Pocket's own keys, what it differs by under it; one row for the date and the account, which opens them, and
// is open already when the date falls in another month (_Compte pour …_), and
// stays open once it has been; one _Valider_, in the middle. Works offline
// (queued). A pot-paid bill shows its pot (the line's, not changed here) and,
// as the amount changes, what the pot covers or the shortfall (Phase 4).
import {
  type Account,
  againstPlan,
  type Cents,
  type DueFailure,
  dateAndAccount,
  dueWriteError,
  HOME_COPY,
  type Id,
  type IsoDate,
  OBJECTS_COPY,
  realAmountTitle,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { KeypadKey } from "../add/keypad-input";
import { PotAvatar } from "../add/PotAvatar";
import { type PotLookup, potLine, potTone } from "../add/pot-payment";
import { textStyle } from "../fonts";
import {
  countsForText,
  type HomeContext,
  type HomeUpcomingRow,
  validateDefaults,
} from "../home/home-model";
import { AmountEntry } from "../objects/AmountEntry";
import { SheetKeypad } from "../objects/SheetKeypad";
import { useSheetAmount } from "../objects/useSheetAmount";
import { writeErrorMessage } from "../plan/useOnline";
import { DateField } from "../system/DateField";
import { FormError } from "../system/FormError";
import { FormSheet, SheetButton } from "../system/FormSheet";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { Reveal } from "../system/Reveal";
import { RingPressable } from "../system/RingPressable";
import { SelectField } from "../system/SelectField";
import { useTheme } from "../theme";
import { widenSeparators } from "./MoneyText";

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
  named = false,
  onClose,
  onValidate,
}: {
  row: HomeUpcomingRow;
  ctx: HomeContext;
  accounts: Account[];
  /** What each pot can still cover (`potLookup`), for a pot-paid bill's line. */
  pots: PotLookup;
  /** Says the bill's name: where what was pressed doesn't stay in sight. */
  named?: boolean;
  onClose: () => void;
  onValidate: (result: ValidateResult) => Promise<void>;
}) {
  const defaults = useMemo(
    () => validateDefaults(row.item, ctx),
    [row.item, ctx],
  );
  const entry = useSheetAmount(defaults.amount);
  const amount = entry.cents;
  const [error, setError] = useState<string | null>(null);
  const onKey = (key: KeypadKey) => {
    entry.press(key);
    setError(null);
  };
  const [date, setDate] = useState<IsoDate>(defaults.date);
  const open = accounts.filter(
    (a) => a.archivedAt === null && a.kind !== "loan",
  );
  const [selected, setAccountId] = useState<Id | null>(defaults.accountId);
  const accountId = open.find((a) => a.id === selected)?.id ?? null;
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<DueFailure | null>(null);
  const formError = dueWriteError(failure, defaults.current);
  const setFormError = (message: string | null) =>
    setFailure(message ? { message, current: defaults.current } : null);
  // The store publishes our own payment before the sheet has left.
  const blocked = saving ? null : defaults.blocked;
  const [details, setDetails] = useState(false);
  // Set before the state is rendered: two fast presses save once.
  const busy = useRef(false);
  const lastClose = useRef<() => void>(() => {});
  const countsFor = countsForText(row.item, date, ctx);
  // Shown once, the two fields stay: a date that puts the bill back in its
  // own month doesn't fold them under the finger.
  if ((countsFor || accountId === null) && !details) setDetails(true);
  const potPayment = defaults.pot
    ? potLine(pots, defaults.pot.id, amount)
    : null;
  const dirty =
    amount !== defaults.amount ||
    date !== defaults.date ||
    accountId !== defaults.accountId;

  const save = async (close: () => void) => {
    if (busy.current || blocked) return;
    lastClose.current = close;
    setFormError(null);
    if (amount === null || amount <= 0) {
      haptic("reject");
      setError(SCHEMA_MESSAGES.amountMissing);
      return;
    }
    if (accountId === null) {
      haptic("reject");
      setFormError(open.length ? HOME_COPY.choosePayer : HOME_COPY.noPayer);
      return;
    }
    busy.current = true;
    setSaving(true);
    try {
      await onValidate({ amount, date, accountId });
    } catch (e) {
      busy.current = false;
      setSaving(false);
      haptic("reject");
      setFormError(writeErrorMessage(e));
      return;
    }
    // Saved: the sheet only has to leave, and nothing in it saves again.
    close();
  };

  return (
    <FormSheet
      title={realAmountTitle(row.line.kind)}
      subtitle={named ? row.view.name : undefined}
      cross
      dirty={dirty && !saving}
      keypad={(bottomInset) => (
        <SheetKeypad onKey={onKey} bottomInset={bottomInset} />
      )}
      onClose={onClose}
      action={(close) => (
        <SheetButton
          object
          label={row.view.validateLabel}
          disabled={!!blocked}
          loading={saving}
          onPress={() => void save(close)}
        />
      )}
    >
      <FormError
        message={blocked ?? formError}
        gap={FIELDS_GAP}
        onRetry={blocked ? undefined : () => void save(lastClose.current)}
      />
      <AmountEntry
        ink
        label={HOME_COPY.realAmount}
        {...entry.entry}
        onKey={onKey}
        errorText={error}
        supportingText={
          entry.helper ?? againstPlan(amount, row.item.planned)?.text ?? null
        }
      />
      {defaults.pot ? (
        <PotNote
          tone={potTone(defaults.pot.id, ctx.lines, ctx.groups)}
          label={defaults.pot.label}
          line={potPayment}
        />
      ) : null}
      <Reveal open={!details} gap={FIELDS_GAP}>
        <Details
          text={dateAndAccount(
            date,
            open.find((a) => a.id === accountId)?.name ?? null,
          )}
          onPress={() => setDetails(true)}
        />
      </Reveal>
      <Reveal open={details} gap={FIELDS_GAP}>
        <View style={styles.fields}>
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
            onChange={(id) => {
              setAccountId(id);
              setFormError(null);
            }}
          />
        </View>
      </Reveal>
    </FormSheet>
  );
}

/** The sheet's own gap between its fields. */
const FIELDS_GAP = space[3];

/** _Date et compte_: opens the two fields. TalkBack says what they hold. */
function Details({ text, onPress }: { text: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <RingPressable
      ring={{ radius: corner.small, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={`${OBJECTS_COPY.dateAndAccount}, ${text}`}
      accessibilityState={{ expanded: false }}
      onPress={onPress}
      style={[styles.details, { borderColor: colors.outlineVariant }]}
    >
      <Icon
        name="expand_more"
        size={size.iconInline}
        color={colors.onSurfaceVariant}
      />
      <View style={styles.detailsText}>
        <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
          {OBJECTS_COPY.dateAndAccount}
        </Text>
      </View>
    </RingPressable>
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

const styles = StyleSheet.create({
  fields: { gap: FIELDS_GAP },
  details: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    minHeight: size.touchTarget,
    paddingVertical: space[1],
    borderTopWidth: size.hairline,
    borderBottomWidth: size.hairline,
  },
  detailsText: { flex: 1 },
  potNote: { gap: space[1], paddingVertical: space[1] },
  potNoteRow: { flexDirection: "row", alignItems: "center", gap: space[2] },
  potNoteText: { flexShrink: 1 },
});
