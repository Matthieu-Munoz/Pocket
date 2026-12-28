// _Tester un achat_ (home.md § Testing a purchase), behind Add's second
// action, on any tab: a price, the answer in one sentence, what three months
// would have left. Nothing is kept until _Ajouter au plan_, which opens the
// plan's form filled in, or _C’est déjà acheté_, which logs it hors plan with
// _Annuler_. Both run once for one opening of the sheet.
import {
  addMonths,
  boughtMessage,
  HOME_COPY,
  newId,
  OBJECTS_COPY,
  type PurchaseView,
  purchaseView,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { useCallback, useEffect, useRef, useState } from "react";
import { deviceToday } from "@/data/today";
import { focusedTab } from "../bars/chrome-store";
import { keepTried } from "../discover/tried";
import { PurchaseActions, PurchaseBody, type PurchaseWhen } from "../objects";
import { SheetKeypad } from "../objects/SheetKeypad";
import { useSheetAmount } from "../objects/useSheetAmount";
import { useStoreView } from "../plan/pocket-store";
import {
  openPrefilled,
  type PurchasePrefill,
  prefillOf,
} from "../plan/purchase-prefill";
import { writeErrorMessage } from "../plan/useOnline";
import { settle } from "../settle";
import { testPurchase } from "../system/AddButtonSecond";
import { FormError } from "../system/FormError";
import { FormSheet } from "../system/FormSheet";
import { haptic } from "../system/haptics";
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
  const price = useSheetAmount(null);
  const amount = price.cents;
  const [when, setWhen] = useState<PurchaseWhen>(() =>
    focusedTab.get() === "index" && homeMonth.get() === next ? "next" : "now",
  );
  // One transaction for one opening, whatever is pressed.
  const [id] = useState(newId);
  const acted = useRef(false);
  const form = useRef<PurchasePrefill | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = purchaseView(input, { amount: amount ?? 0, when });
  // From the press on, the answer stays what it was: once saved, the month
  // counts the purchase, and the sheet would count it again as it leaves.
  const [pressed, setPressed] = useState<PurchaseView | null>(null);
  const view = pressed ?? live;
  const { ready } = live;
  useEffect(() => {
    if (ready) keepTried("test");
  }, [ready]);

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
    setPressed(live);
    setSaving(true);
    setError(null);
    try {
      await writes.saveTransaction(
        id,
        boughtBody(amount, deviceToday(), accountId),
      );
    } catch (e) {
      acted.current = false;
      setPressed(null);
      setSaving(false);
      haptic("reject");
      setError(writeErrorMessage(e));
      return;
    }
    haptic("confirm");
    snackbar.show({
      message: boughtMessage(amount),
      action: {
        label: HOME_COPY.undo,
        onPress: () =>
          settle(writes.deleteTransaction(id), {
            failed: (e) => snackbar.show({ message: writeErrorMessage(e) }),
          }),
      },
    });
    close();
  };
  return (
    <FormSheet
      title={OBJECTS_COPY.test}
      cross
      dirty={false}
      keypad={(bottomInset) => (
        <SheetKeypad onKey={price.press} bottomInset={bottomInset} />
      )}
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
      <FormError gap={space[3]} message={error} />
      <PurchaseBody
        view={view}
        {...price.entry}
        helper={price.helper}
        onWhen={setWhen}
      />
    </FormSheet>
  );
}
