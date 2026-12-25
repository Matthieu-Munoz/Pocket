// The lock screen's second way out, when the lock's setting can't be read
// (app-lock.md): _Se déconnecter_ under _Déverrouiller_, with the sign-out's
// own confirmation and nothing in it that reads the budget (no export, no
// backup, no words). Its dialog opens in its own window, over the lock's.
import { type ReactNode, useState } from "react";
import {
  auth,
  localDataPort,
  planSignOut,
  SignOutNeedsConfirmation,
  type SignOutPlan,
} from "@/data/auth";
import { SignOutDialog } from "@/ui/account/AccountDialogs";
import { lockedSignOutDialog, removalNote } from "@/ui/account/account-model";
import { useLivePlan } from "@/ui/account/live-plan";

/** The button's action, its dialog, and what the lock screen says of a try that failed. */
export function useLockedSignOut(done: () => void): {
  busy: boolean;
  note: string | null;
  start: () => void;
  dialog: ReactNode;
} {
  const [plan, setPlan] = useState<SignOutPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const start = async () => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      setPlan(await planSignOut(localDataPort(), { canPush: false }));
    } catch (error) {
      setNote(removalNote(error));
    } finally {
      setBusy(false);
    }
  };
  useLivePlan(
    plan,
    () => planSignOut(localDataPort(), { canPush: false }),
    setPlan,
  );
  const signOut = async (confirm: string, shown: SignOutPlan) => {
    setPlan(null);
    setBusy(true);
    try {
      await auth.signOut({ confirm, shown });
      done();
    } catch (error) {
      if (error instanceof SignOutNeedsConfirmation) setPlan(error.plan);
      else setNote(removalNote(error));
    } finally {
      setBusy(false);
    }
  };
  return {
    busy,
    note,
    start: () => void start(),
    dialog: plan ? (
      <SignOutDialog
        dialog={lockedSignOutDialog(plan)}
        onConfirm={(typed) => void signOut(typed, plan)}
        onBackup={() => {}}
        onExport={() => {}}
        onClose={() => setPlan(null)}
      />
    ) : null,
  };
}
