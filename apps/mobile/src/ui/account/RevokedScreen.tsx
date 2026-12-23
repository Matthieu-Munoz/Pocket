// /revoked: _Ce téléphone a été retiré de ton Pocket._ (devices.md § This
// phone revoked), the phone's side of the web's /unlock?etat=retire, with
// its two actions: _L’ajouter à nouveau_ (sign in again; the first run then
// pairs this phone) and _Se déconnecter_, through the same dialog as
// Réglages › Compte Google (unsent changes listed, the plain export,
// `SUPPRIMER`). Nothing is sent from here: the phone has no session.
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
import { Page } from "@/keys/parts";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { useSnackbar } from "../system/snackbar";
import { SignOutDialog } from "./AccountDialogs";
import { fileActionNote, signOutDialog } from "./account-model";
import { revokedView } from "./revoked-model";

export function RevokedScreen() {
  const view = revokedView();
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

  const startSignOut = async () => {
    if (busy) return;
    setBusy(true);
    try {
      // No session: nothing can be sent first.
      setPlan(await planSignOut(localDataPort(), { canPush: false }));
    } catch (error) {
      failed(error);
    } finally {
      setBusy(false);
    }
  };

  const signOut = async (confirm: string) => {
    setPlan(null);
    try {
      await auth.signOut({ confirm });
      haptic("confirm");
      router.replace("/sign-in");
    } catch (error) {
      if (error instanceof SignOutNeedsConfirmation) setPlan(error.plan);
      else failed(error);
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
    <Page
      heading={view.title}
      footer={
        <>
          <Button
            variant="primary"
            label={view.addAgain.label}
            onPress={() => router.replace(view.addAgain.href)}
            fullWidth
          />
          <Button
            variant="text"
            icon="logout"
            label={view.signOut}
            loading={busy}
            onPress={() => void startSignOut()}
            fullWidth
          />
        </>
      }
    >
      {plan ? (
        <SignOutDialog
          dialog={signOutDialog(plan)}
          onConfirm={(typed) => void signOut(typed)}
          onBackup={() => void fileAction("backup")}
          onExport={() => void fileAction("export")}
          onClose={() => setPlan(null)}
        />
      ) : null}
    </Page>
  );
}
