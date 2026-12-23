// /revoked: _Ce téléphone a été retiré de ton Pocket._ (devices.md § This
// phone revoked), the phone's side of the web's /unlock?etat=retire, with
// its two actions: _L’ajouter à nouveau_ (sign in again; the first run then
// pairs this phone) and _Se déconnecter_, through the same dialog as
// Réglages › Compte Google (unsent changes listed, the plain export,
// `SUPPRIMER`). Nothing is sent from here: the phone has no session.
import { router } from "expo-router";
import { Page } from "@/keys/parts";
import { Button } from "../system/Button";
import { revokedView } from "./revoked-model";
import { SignOutButton } from "./SignOutButton";

export function RevokedScreen() {
  const view = revokedView();
  return (
    <Page
      heading={view.title}
      // TalkBack starts on it, not on the footer, which doesn't fade in.
      focusHeading
      footer={
        <>
          <Button
            variant="primary"
            label={view.addAgain.label}
            onPress={() => router.replace(view.addAgain.href)}
            fullWidth
          />
          <SignOutButton canPush={false} />
        </>
      }
    >
      {null}
    </Page>
  );
}
