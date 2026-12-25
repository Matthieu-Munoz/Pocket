// _Se déconnecter_ as a page's text button (devices.md § This phone revoked;
// pairing.md, signed in with the wrong Google account): the same dialog as
// Réglages › Compte Google (unsent changes sent first or listed, the plain
// export, `SUPPRIMER`), then the sign-in screen.
import { ApiError, ERROR_MESSAGES } from "@pocket/shared";
import { router } from "expo-router";
import { useState } from "react";
import {
  auth,
  localDataPort,
  planSignOut,
  SignOutNeedsConfirmation,
  type SignOutPlan,
} from "@/data/auth";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { useSnackbar } from "../system/snackbar";
import { SignOutDialog } from "./AccountDialogs";
import { fileActionNote, removalNote, signOutDialog } from "./account-model";
import { ACCOUNT_COPY as C } from "./copy";
import { useLivePlan } from "./live-plan";

export function SignOutButton({
  canPush,
}: {
  /** The phone has a session and a connection: what is unsent goes first. */
  canPush: boolean;
}) {
  const snackbar = useSnackbar();
  const [plan, setPlan] = useState<SignOutPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const failed = (error: unknown) => {
    haptic("reject");
    snackbar.show({
      message:
        error instanceof ApiError ? error.message : ERROR_MESSAGES.server,
    });
  };

  const start = async () => {
    if (busy) return;
    setBusy(true);
    try {
      setPlan(await planSignOut(localDataPort(), { canPush }));
    } catch (error) {
      failed(error);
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
    try {
      await auth.signOut({ confirm, shown });
      haptic("confirm");
      router.replace("/sign-in");
    } catch (error) {
      if (error instanceof SignOutNeedsConfirmation) setPlan(error.plan);
      else {
        haptic("reject");
        snackbar.show({ message: removalNote(error) });
      }
    }
  };

  const fileAction = async (kind: "backup" | "export") => {
    const port = localDataPort();
    const note = await fileActionNote(
      kind,
      kind === "backup" ? port.saveBackup : port.exportPlain,
    );
    if (note) snackbar.show({ message: note });
  };

  return (
    <>
      <Button
        variant="text"
        icon="logout"
        label={C.signOut}
        loading={busy}
        onPress={() => void start()}
        fullWidth
      />
      {plan ? (
        <SignOutDialog
          dialog={signOutDialog(plan)}
          onConfirm={(typed) => void signOut(typed, plan)}
          onBackup={() => void fileAction("backup")}
          onExport={() => void fileAction("export")}
          onClose={() => setPlan(null)}
        />
      ) : null}
    </>
  );
}
