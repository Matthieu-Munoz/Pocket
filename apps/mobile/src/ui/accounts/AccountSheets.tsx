// Comptes' bottom sheets (system-components § Bottom sheets, D31: the
// trigger's label as title, one full-width primary button, no _Annuler_):
//
// - The pending transfer's detail (accounts.md § Interactions, Pending row):
//   its amount editable before _C’est fait_, the direction, the origin, its
//   age; _Supprimer_ with undo (a pot payment's note says its expense will
//   count in the month). Both online only (Phase 4 Decisions): offline the
//   sheet reads _Disponible en ligne_ and writes nothing.
// - Correct balance (accounts.md § Correct balance): _Solde dans Pocket_, the
//   bank's figure, the live _Ajustement de −12,40 €_; a gap is queued
//   offline; _C’est le même solde_ needs the route (it writes _Vérifié le_).
//   A queued op the server may already have refuses the correction with
//   _Le serveur ne répond pas. Réessaie dans un moment._ (nothing written).
import {
  ACCOUNTS_COPY,
  type Cents,
  correctedMessage,
  formatMoney,
  type Id,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useAccounts } from "@/data/accounts";
import { useLocalData } from "@/data/local";
import {
  correctBalance,
  deletePendingOnline,
  deleteTransaction,
  restorePendingOnline,
  updatePendingOnline,
} from "@/data/mutations";
import { ACTIVITY_COPY } from "../activity/copy";
import { textStyle } from "../fonts";
import { PLAN_COPY } from "../plan/copy";
import { FormError } from "../plan/FormError";
import { FormSheet, SheetButton } from "../plan/FormSheet";
import { useOnline, writeErrorMessage } from "../plan/useOnline";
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
  const online = useOnline();
  const { data } = useLocalData();
  const acc = useAccounts();
  const { pending, view } = item;
  const [amount, setAmount] = useState<Cents | null>(pending.amount);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const lastClose = useRef<() => void>(() => {});
  const dirty = amount !== pending.amount;

  const save = async (close: () => void) => {
    if (busy || !online) return;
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
      await updatePendingOnline(pending.id, amount);
      close();
    } catch (e) {
      setFormError(writeErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (close: () => void) => {
    if (busy || !online) return;
    setFormError(null);
    setBusy("delete");
    try {
      await deletePendingOnline(pending.id);
      close();
      snackbar.show({
        message: view.deletedMessage,
        action: {
          label: ACTIVITY_COPY.undo,
          onPress: () =>
            settle(restorePendingOnline(pending.id), {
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
              disabled={!online || busy !== null}
              onPress={() => void remove(close)}
            />
          </View>
          <SheetButton
            label={PLAN_COPY.save}
            loading={busy === "save"}
            disabled={!online}
            onPress={() => void save(close)}
          />
          {!online ? (
            <Text
              style={[textStyle("bodyMedium"), styles.center, { color: muted }]}
            >
              {ACCOUNTS_COPY.onlineOnly}
            </Text>
          ) : null}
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
        disabled={!online || busy !== null}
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
  const online = useOnline();
  const [typed, setTyped] = useState<Cents | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const lastClose = useRef<() => void>(() => {});
  const sheet = correctSheet({ current, typed, loan, online });

  const save = async (close: () => void) => {
    if (saving || !sheet.canSave || typed === null || sheet.gap === null)
      return;
    lastClose.current = close;
    setFormError(null);
    setSaving(true);
    const gap = sheet.gap;
    try {
      const { transactionId } = await correctBalance(accountId, typed, potId);
      close();
      if (transactionId !== null && gap !== 0)
        snackbar.show({
          message: correctedMessage(gap),
          action: {
            label: ACTIVITY_COPY.undo,
            // Deleting the adjustment; _Vérifié le_ stays (Decisions).
            onPress: () => settle(deleteTransaction(transactionId)),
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
          {sheet.note ? (
            <Text
              style={[textStyle("bodyMedium"), styles.center, { color: muted }]}
            >
              {sheet.note}
            </Text>
          ) : null}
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
  center: { textAlign: "center" },
  subtitle: { marginTop: -space[3] },
  pocketRow: { flexDirection: "row", alignItems: "center", gap: space[2] },
  grow: { flex: 1 },
});
