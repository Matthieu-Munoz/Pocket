// _Autre montant_ of a bill to confirm: _Montant payé, Électricité_ with
// Pocket's keys, and behind one row the day it was paid and from where
// (HZ-53), as Home's _Valider_ sheet (`ui/pocket/ValidateSheet`). The row
// opens by itself when the day falls in another budget month: it says the
// bill still counts for its own.
import {
  type Account,
  budgetMonthOf,
  CLOTURE_COPY as C,
  type Cents,
  dateAndAccount,
  formatMoney,
  HOME_COPY,
  type Id,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  OBJECTS_COPY,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { DateField } from "../system/DateField";
import { Icon } from "../system/Icon";
import { Reveal } from "../system/Reveal";
import { RingPressable } from "../system/RingPressable";
import { SelectField } from "../system/SelectField";
import { useTheme } from "../theme";
import { AmountSheet } from "./AmountSheet";

export type Paid = { amount: Cents; date: IsoDate; accountId: Id | null };

export function PaidSheet({
  name,
  month,
  planned,
  start,
  date: startDate,
  accountId: startAccount,
  today,
  rules,
  accounts,
  onPaid,
  onClose,
}: {
  name: string;
  /** The month it counts for, whatever its day. */
  month: MonthKey;
  planned: Cents;
  start: Cents;
  date: IsoDate;
  /** Null: no open account pays; the save says so. */
  accountId: Id | null;
  today: IsoDate;
  rules: MonthStartRule[];
  /** The open accounts that can pay. */
  accounts: readonly Pick<Account, "id" | "name">[];
  /** Resolved: the sheet goes. Rejected: it stays, with the error. */
  onPaid: (paid: Paid) => Promise<void> | void;
  onClose: () => void;
}) {
  const [date, setDate] = useState(startDate);
  const [accountId, setAccountId] = useState(startAccount);
  const [details, setDetails] = useState(false);
  const countsFor =
    rules.length > 0 && budgetMonthOf(date, rules) !== month
      ? HOME_COPY.countsFor(month)
      : null;
  // Shown once, the two fields stay (`ValidateSheet`).
  if (countsFor && !details) setDetails(true);
  return (
    <AmountSheet
      title={C.paidTitle(name)}
      label={C.amountField}
      start={start}
      hint={(c) =>
        c === null || c === planned
          ? null
          : C.diffPlanned(formatMoney(Math.abs(c - planned)), c > planned)
      }
      button={C.validateButton}
      moreChanged={date !== startDate || accountId !== startAccount}
      onDone={(amount) => onPaid({ amount, date, accountId })}
      onClose={onClose}
      more={
        <>
          <Reveal open={!details} gap={space[3]}>
            <Details
              text={dateAndAccount(
                date,
                accounts.find((a) => a.id === accountId)?.name ?? null,
              )}
              onPress={() => setDetails(true)}
            />
          </Reveal>
          <Reveal open={details} gap={space[3]}>
            <View style={styles.fields}>
              <DateField
                label={HOME_COPY.date}
                value={date}
                max={today}
                onChange={setDate}
                supportingText={countsFor ?? undefined}
              />
              <SelectField<Id>
                label={HOME_COPY.account}
                value={accountId}
                options={accounts.map((a) => ({ value: a.id, label: a.name }))}
                onChange={setAccountId}
              />
            </View>
          </Reveal>
        </>
      }
    />
  );
}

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
      testID="paid-details"
    >
      <Icon
        name="expand_more"
        size={size.iconInline}
        color={colors.onSurfaceVariant}
      />
      <Text
        style={[
          textStyle("bodyLarge"),
          styles.detailsText,
          { color: colors.onSurface },
        ]}
      >
        {OBJECTS_COPY.dateAndAccount}
      </Text>
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  fields: { gap: space[3] },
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
});
