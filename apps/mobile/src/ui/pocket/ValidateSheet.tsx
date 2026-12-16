// The _Valider_ sheet (patterns § À valider): _Montant de la facture_, filled
// in with the plan on the decimal keyboard, _Prévu : 68 €_ under it or what
// it differs by; one row for the date and the account, which opens them, and
// is open already when the date falls in another month (_Compte pour …_), and
// stays open once it has been; one full-width _Valider_ (D31). Works offline
// (queued). A pot-paid bill shows its pot (the line's, not changed here) and,
// as the amount changes, what the pot covers or the shortfall (Phase 4).
import {
  type Account,
  againstPlan,
  type Cents,
  dateAndAccount,
  HOME_COPY,
  type Id,
  type IsoDate,
  OBJECTS_COPY,
  realAmountTitle,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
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
import { FormError } from "../plan/FormError";
import { FormSheet, SheetButton } from "../plan/FormSheet";
import { writeErrorMessage } from "../plan/useOnline";
import { DateField } from "../system/DateField";
import { Icon } from "../system/Icon";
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
  const [details, setDetails] = useState(false);
  // Set before the state is rendered: two fast presses save once.
  const busy = useRef(false);
  const lastClose = useRef<() => void>(() => {});
  const countsFor = countsForText(row.item, date, ctx);
  // Shown once, the two fields stay: a date that puts the bill back in its
  // own month doesn't fold them under the finger.
  if (countsFor && !details) setDetails(true);
  const potPayment = defaults.pot
    ? potLine(pots, defaults.pot.id, amount)
    : null;
  const dirty =
    amount !== defaults.amount ||
    date !== defaults.date ||
    accountId !== defaults.accountId;

  const save = async (close: () => void) => {
    if (busy.current) return;
    lastClose.current = close;
    setFormError(null);
    if (amount === null || amount <= 0) {
      setError(parseError ?? SCHEMA_MESSAGES.amountMissing);
      return;
    }
    if (accountId === null) return;
    busy.current = true;
    setSaving(true);
    try {
      await onValidate({ amount, date, accountId });
    } catch (e) {
      busy.current = false;
      setSaving(false);
      setFormError(writeErrorMessage(e));
      return;
    }
    // Saved: the sheet only has to leave, and nothing in it saves again.
    close();
  };

  return (
    <FormSheet
      title={realAmountTitle(row.line.kind)}
      subtitle={row.view.name}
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
      <AmountEntry
        ink
        label={HOME_COPY.realAmount}
        value={amount}
        onChange={(cents, err) => {
          setAmount(cents);
          setParseError(err);
          setError(null);
        }}
        errorText={error}
        supportingText={
          againstPlan(amount, row.item.planned)?.text ?? defaults.planned
        }
      />
      {defaults.pot ? (
        <PotNote
          tone={potTone(defaults.pot.id, ctx.lines, ctx.groups)}
          label={defaults.pot.label}
          line={potPayment}
        />
      ) : null}
      {details ? null : (
        <Details
          text={dateAndAccount(
            date,
            open.find((a) => a.id === accountId)?.name ?? null,
          )}
          onPress={() => setDetails(true)}
        />
      )}
      {details ? (
        <>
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
        </>
      ) : null}
    </FormSheet>
  );
}

/** _Date et compte_, with what they are: opens the two fields. */
function Details({ text, onPress }: { text: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <RingPressable
      ring={{ radius: corner.small, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={`${OBJECTS_COPY.dateAndAccount}, ${text}`}
      accessibilityState={{ expanded: false }}
      onPress={onPress}
      style={styles.details}
    >
      <View style={styles.detailsText}>
        <Text
          style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
        >
          {OBJECTS_COPY.dateAndAccount}
        </Text>
        <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
          {text}
        </Text>
      </View>
      <Icon name="expand_more" color={colors.onSurfaceVariant} />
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
  details: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: size.touchTarget,
    paddingVertical: space[1],
  },
  detailsText: { flex: 1 },
  potNote: { gap: space[1], paddingVertical: space[1] },
  potNoteRow: { flexDirection: "row", alignItems: "center", gap: space[2] },
  potNoteText: { flexShrink: 1 },
});
