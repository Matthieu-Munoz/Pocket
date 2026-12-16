// _Tester un achat_ (home.md § Testing a purchase), behind Add's second
// action, on any tab: a price, the answer in one sentence, what three months
// would have left. Nothing is kept until _Ajouter au plan_, which opens the
// plan's form filled in, or _C’est déjà acheté_, which logs it hors plan with
// _Annuler_. Both run once for one opening of the sheet.
import {
  addMonths,
  type Cents,
  HOME_COPY,
  newId,
  OBJECTS_COPY,
  purchaseView,
} from "@pocket/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { deviceToday } from "@/data/today";
import { focusedTab } from "../bars/chrome-store";
import { PurchaseActions, PurchaseBody, type PurchaseWhen } from "../objects";
import { FormError } from "../plan/FormError";
import { FormSheet } from "../plan/FormSheet";
import { useStoreView } from "../plan/pocket-store";
import {
  openPrefilled,
  type PurchasePrefill,
  prefillOf,
} from "../plan/purchase-prefill";
import { writeErrorMessage } from "../plan/useOnline";
import { boughtMessage } from "../pocket/sheet-copy";
import { settle } from "../settle";
import { testPurchase } from "../system/AddButtonSecond";
import { useSnackbar } from "../system/snackbar";
import {
  boughtBody,
  hasBudget,
  homeMonth,
  type PurchaseData,
  purchaseData,
} from "./purchase";
import { useTodayBundle } from "./store-data";
import { writes } from "./writes";

/** Gives Add its second action, and has its sheet. Mounted under the tabs. */
export function PurchaseHost() {
  const budget = useStoreView(hasBudget) ?? false;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!budget) return;
    const show = () => setOpen(true);
    testPurchase.set(show);
    return () => {
      if (testPurchase.get() === show) testPurchase.set(null);
    };
  }, [budget]);
  const close = useCallback(() => setOpen(false), []);
  return open ? <OpenSheet onClose={close} /> : null;
}

function OpenSheet({ onClose }: { onClose: () => void }) {
  const data = useTodayBundle(purchaseData);
  return data ? <PurchaseSheet data={data} onClose={onClose} /> : null;
}

export function PurchaseSheet({
  data,
  onClose,
}: {
  data: PurchaseData;
  onClose: () => void;
}) {
  const { input, rules, accountId } = data;
  const snackbar = useSnackbar();
  const next = input.coming[0]?.month ?? addMonths(input.month, 1);
  const [amount, setAmount] = useState<Cents | null>(null);
  const [when, setWhen] = useState<PurchaseWhen>(() =>
    focusedTab.get() === "index" && homeMonth.get() === next ? "next" : "now",
  );
  // One transaction for one opening, whatever is pressed.
  const [id] = useState(newId);
  const acted = useRef(false);
  const form = useRef<PurchasePrefill | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const view = purchaseView(input, { amount: amount ?? 0, when });

  const add = (close: () => void) => {
    if (acted.current || !amount) return;
    acted.current = true;
    const today = deviceToday();
    form.current = prefillOf(when, { amount, today, rules, next, accountId });
    close();
  };
  const bought = async (close: () => void) => {
    if (acted.current || !amount || !accountId) return;
    acted.current = true;
    setSaving(true);
    setError(null);
    try {
      await writes.saveTransaction(
        id,
        boughtBody(amount, deviceToday(), accountId),
      );
    } catch (e) {
      acted.current = false;
      setSaving(false);
      setError(writeErrorMessage(e));
      return;
    }
    snackbar.show({
      message: boughtMessage(amount),
      action: {
        label: HOME_COPY.undo,
        onPress: () => settle(writes.deleteTransaction(id)),
      },
    });
    close();
  };
  return (
    <FormSheet
      title={OBJECTS_COPY.test}
      dirty={false}
      onClose={() => {
        onClose();
        if (form.current) openPrefilled(form.current);
      }}
      action={(close) => (
        <PurchaseActions
          view={view}
          saving={saving}
          onAdd={() => add(close)}
          onBought={() => void bought(close)}
        />
      )}
    >
      <FormError message={error} />
      <PurchaseBody
        view={view}
        amount={amount}
        onAmount={setAmount}
        onWhen={setWhen}
      />
    </FormSheet>
  );
}
