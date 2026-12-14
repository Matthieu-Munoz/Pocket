// Comptes' bottom sheets (system-components § Bottom sheets, D31: the
// trigger's label as title, one full-width primary button, no _Annuler_):
//
// - The pending transfer's detail (accounts.md § Interactions, Pending row):
//   its amount editable before _C’est fait_, the direction, the origin, its
//   age; _Supprimer_ with undo (a pot payment's note says its expense will
//   count in the month).
// - Correct balance (accounts.md § Correct balance): _Solde dans Pocket_, the
//   bank's figure, the live _Ajustement de −12,40 €_, or _C’est le même
//   solde_, which writes _Vérifié le_.
//
// Every write is a command on the local store, offline too (local-first
// plan, Task RMP1).
import {
  type Cents,
  correctedMessage,
  formatMoney,
  type Id,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { deviceToday } from "@/data/today";
import { ACTIVITY_COPY } from "../activity/copy";
import { textStyle } from "../fonts";
import { PLAN_COPY } from "../plan/copy";
import { FormError } from "../plan/FormError";
import { FormSheet, SheetButton } from "../plan/FormSheet";
import {
  localApi as api,
  usePocketAccounts,
  usePocketData,
} from "../plan/pocket-store";
import { writeErrorMessage } from "../plan/useOnline";
import { MoneyText } from "../pocket/MoneyText";
import { settle } from "../settle";
import { AmountField } from "../system/AmountField";
import { Button } from "../system/Button";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import type { PendingItem } from "./comptes-model";
import {
  correctSheet,
  correctWriteMessage,
  pendingAmountCheck,
} from "./sheets-model";

// ---- pending transfer ----

export function PendingSheet({
  item,
  onClose,
}: {
  item: PendingItem;
  onClose: () => void;
}) {
  const theme = useTheme();
  const muted = theme.colors.onSurfaceVariant;
  const snackbar = useSnackbar();
  const { data } = usePocketData(deviceToday());
  const acc = usePocketAccounts(data);
  const { pending, view } = item;
  const [amount, setAmount] = useState<Cents | null>(pending.amount);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const lastClose = useRef<() => void>(() => {});
  const dirty = amount !== pending.amount;

  const save = async (close: () => void) => {
    if (busy) return;
    lastClose.current = close;
    setFormError(null);
    if (!dirty) {
      close();
      return;
    }
    const check = data ? pendingAmountCheck(pending, amount, data, acc) : null;
    setError(check);
    if (check || amount === null) return;
    setBusy("save");
    try {
      await api.transfersUpdate({
        params: { id: pending.id },
        body: { amount },
      });
      close();
    } catch (e) {
      setFormError(writeErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (close: () => void) => {
    if (busy) return;
    setFormError(null);
    setBusy("delete");
    try {
      await api.transfersDelete({ params: { id: pending.id } });
      close();
      snackbar.show({
        message: view.deletedMessage,
        action: {
          label: ACTIVITY_COPY.undo,
          onPress: () =>
            settle(api.transfersRestore({ params: { id: pending.id } }), {
              failed: (e) => snackbar.show({ message: writeErrorMessage(e) }),
            }),
        },
      });
    } catch (e) {
      setFormError(writeErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <FormSheet
      title={view.title}
      dirty={dirty && busy === null}
      onClose={onClose}
      action={(close) => (
        <>
          {view.deleteNote ? (
            <Text style={[textStyle("bodyMedium"), { color: muted }]}>
              {view.deleteNote}
            </Text>
          ) : null}
          <View style={styles.start}>
            <Button
              variant="text"
              icon="delete"
              label={PLAN_COPY.remove}
              loading={busy === "delete"}
              disabled={busy !== null}
              onPress={() => void remove(close)}
            />
          </View>
          <SheetButton
            label={PLAN_COPY.save}
            loading={busy === "save"}
            onPress={() => void save(close)}
          />
        </>
      )}
    >
      <FormError
        message={formError}
        onRetry={() => void save(lastClose.current)}
      />
      <Text style={[textStyle("bodyLarge"), { color: theme.colors.onSurface }]}>
        {view.direction}
      </Text>
      {view.origin ? (
        <Text style={[textStyle("bodyMedium"), { color: muted }]}>
          {view.origin}
        </Text>
      ) : null}
      <Text style={[textStyle("bodySmall"), { color: muted }]}>{view.age}</Text>
      <AmountField
        label={PLAN_COPY.amount}
        value={amount}
        main
        disabled={busy !== null}
        errorText={error}
        onChange={(cents) => {
          setAmount(cents);
          if (error) setError(null);
        }}
      />
    </FormSheet>
  );
}

// ---- correct balance ----

export function CorrectSheet({
  accountId,
  potId,
  name,
  current,
  loan,
  onClose,
}: {
  accountId: Id;
  /** A pot's own balance (the pot detail). */
  potId?: Id;
  /** Under the title: the account (or pot) corrected. */
  name: string;
  /** _Solde dans Pocket_ (a loan: what is still owed). */
  current: Cents;
  loan: boolean;
  onClose: () => void;
}) {
  const theme = useTheme();
  const muted = theme.colors.onSurfaceVariant;
  const snackbar = useSnackbar();
  const [typed, setTyped] = useState<Cents | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const lastClose = useRef<() => void>(() => {});
  const sheet = correctSheet({ current, typed, loan });

  const save = async (close: () => void) => {
    if (saving || !sheet.canSave || typed === null || sheet.gap === null)
      return;
    lastClose.current = close;
    setFormError(null);
    setSaving(true);
    const gap = sheet.gap;
    try {
      const { transaction } = await api.accountsCorrect({
        params: { id: accountId },
        body: { balance: typed, ...(potId === undefined ? {} : { potId }) },
      });
      const transactionId = transaction?.id ?? null;
      close();
      if (transactionId !== null && gap !== 0)
        snackbar.show({
          message: correctedMessage(gap),
          action: {
            label: ACTIVITY_COPY.undo,
            // Deleting the adjustment; _Vérifié le_ stays (Decisions).
            onPress: () =>
              settle(api.transactionsDelete({ params: { id: transactionId } })),
          },
        });
    } catch (e) {
      setFormError(correctWriteMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormSheet
      title={sheet.title}
      dirty={typed !== null && !saving}
      onClose={onClose}
      action={(close) => (
        <>
          <SheetButton
            label={sheet.button}
            loading={saving}
            disabled={!sheet.canSave}
            onPress={() => void save(close)}
          />
        </>
      )}
    >
      <Text style={[textStyle("bodyLarge"), styles.subtitle, { color: muted }]}>
        {name}
      </Text>
      <FormError
        message={formError}
        onRetry={() => void save(lastClose.current)}
      />
      <View
        accessible
        accessibilityLabel={`${sheet.pocketLabel}, ${formatMoney(current, { centsMode: "always", sign: loan ? "none" : "negativeOnly" })}`}
        style={styles.pocketRow}
      >
        <Text
          style={[
            textStyle("bodyLarge"),
            styles.grow,
            { color: theme.colors.onSurface },
          ]}
        >
          {sheet.pocketLabel}
        </Text>
        <MoneyText
          cents={current}
          kind="real"
          sign={loan ? "none" : "negativeOnly"}
        />
      </View>
      <AmountField
        label={sheet.fieldLabel}
        value={typed}
        main
        allowZero
        allowNegative={!loan}
        disabled={saving}
        supportingText={sheet.helper}
        onChange={(cents) => setTyped(cents)}
      />
      {sheet.preview ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[textStyle("bodyMedium"), { color: theme.colors.onSurface }]}
        >
          {sheet.preview}
        </Text>
      ) : null}
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  start: { alignItems: "flex-start", marginStart: -space[4] },
  subtitle: { marginTop: -space[3] },
  pocketRow: { flexDirection: "row", alignItems: "center", gap: space[2] },
  grow: { flex: 1 },
});
