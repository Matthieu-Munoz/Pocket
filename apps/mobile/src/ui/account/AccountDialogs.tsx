// The account's dialogs (settings.md § Compte Google; 09-content §
// Confirmation dialogs): _Se déconnecter ?_ by mode, _Supprimer ton compte ?_
// and _Supprimer aussi les données de ce téléphone ?_. Native Compose
// dialogs with their own text buttons. The typed confirmation (_Écris
// SUPPRIMER pour confirmer_) is Compose's outlined text field inside the
// dialog: a native dialog can't host Pocket's React Native field (the lane's
// report names the gap).
import {
  AlertDialog,
  Column,
  Text as ComposeText,
  OutlinedTextField,
  TextButton,
} from "@expo/ui/jetpack-compose";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { isConfirmWord } from "@/data/auth";
import { PocketHost } from "../system/PocketHost";
import { useTheme } from "../theme";
import type { SignOutDialog as SignOutDialogView } from "./account-model";
import { ACCOUNT_COPY as C } from "./copy";

function TypedField({ onChange }: { onChange: (text: string) => void }) {
  const { colors } = useTheme();
  return (
    <OutlinedTextField
      singleLine
      onValueChange={onChange}
      keyboardOptions={{
        capitalization: "characters",
        autoCorrectEnabled: false,
      }}
      colors={{
        focusedIndicatorColor: colors.primary,
        unfocusedIndicatorColor: colors.outline,
        focusedLabelColor: colors.primary,
        unfocusedLabelColor: colors.onSurfaceVariant,
        cursorColor: colors.primary,
        focusedTextColor: colors.onSurface,
        unfocusedTextColor: colors.onSurface,
      }}
    >
      <OutlinedTextField.Label>
        <ComposeText>{C.typeToConfirm}</ComposeText>
      </OutlinedTextField.Label>
    </OutlinedTextField>
  );
}

/**
 * _Se déconnecter ?_ (sync on; with unsent changes, the plain export and
 * `SUPPRIMER`) or _Se déconnecter et effacer ton budget ?_ (the data home).
 * The typed word goes to `signOut`, which refuses without it.
 */
export function SignOutDialog({
  dialog,
  onConfirm,
  onBackup,
  onExport,
  onClose,
}: {
  dialog: SignOutDialogView;
  onConfirm: (typed: string) => void;
  onBackup: () => void;
  onExport: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [typed, setTyped] = useState("");
  const enabled = !dialog.typed || isConfirmWord(typed);
  return (
    <PocketHost style={styles.dialogHost}>
      <AlertDialog
        onDismissRequest={onClose}
        colors={{ containerColor: colors.surfaceContainerHigh }}
      >
        <AlertDialog.Title>
          <ComposeText>{dialog.title}</ComposeText>
        </AlertDialog.Title>
        <AlertDialog.Text>
          <Column verticalArrangement={{ spacedBy: 12 }}>
            {dialog.body.map((paragraph) => (
              <ComposeText key={paragraph}>{paragraph}</ComposeText>
            ))}
            {dialog.backup ? (
              <TextButton onClick={onBackup}>
                <ComposeText>{dialog.backup}</ComposeText>
              </TextButton>
            ) : null}
            {dialog.exportData ? (
              <TextButton onClick={onExport}>
                <ComposeText>{dialog.exportData}</ComposeText>
              </TextButton>
            ) : null}
            {dialog.typed ? <TypedField onChange={setTyped} /> : null}
          </Column>
        </AlertDialog.Text>
        <AlertDialog.ConfirmButton>
          <TextButton
            onClick={() => onConfirm(typed)}
            enabled={enabled}
            colors={
              dialog.confirmIsError ? { contentColor: colors.error } : undefined
            }
          >
            <ComposeText>{dialog.confirm}</ComposeText>
          </TextButton>
        </AlertDialog.ConfirmButton>
        <AlertDialog.DismissButton>
          <TextButton onClick={onClose}>
            <ComposeText>{C.cancel}</ComposeText>
          </TextButton>
        </AlertDialog.DismissButton>
      </AlertDialog>
    </PocketHost>
  );
}

/** _Supprimer ton compte ?_ with the typed confirmation. */
export function DeleteAccountDialog({
  onConfirm,
  onClose,
}: {
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [typed, setTyped] = useState("");
  return (
    <PocketHost style={styles.dialogHost}>
      <AlertDialog
        onDismissRequest={onClose}
        colors={{ containerColor: colors.surfaceContainerHigh }}
      >
        <AlertDialog.Title>
          <ComposeText>{C.deleteTitle}</ComposeText>
        </AlertDialog.Title>
        <AlertDialog.Text>
          <Column verticalArrangement={{ spacedBy: 12 }}>
            <ComposeText>{C.deleteBody}</ComposeText>
            <TypedField onChange={setTyped} />
          </Column>
        </AlertDialog.Text>
        <AlertDialog.ConfirmButton>
          <TextButton
            onClick={onConfirm}
            enabled={isConfirmWord(typed)}
            colors={{ contentColor: colors.error }}
          >
            <ComposeText>{C.remove}</ComposeText>
          </TextButton>
        </AlertDialog.ConfirmButton>
        <AlertDialog.DismissButton>
          <TextButton onClick={onClose}>
            <ComposeText>{C.cancel}</ComposeText>
          </TextButton>
        </AlertDialog.DismissButton>
      </AlertDialog>
    </PocketHost>
  );
}

/** After the deletion request: _Garder_ (the default, dismissing keeps) or _Supprimer_. */
export function KeepDataDialog({
  onRemove,
  onKeep,
}: {
  onRemove: () => void;
  onKeep: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PocketHost style={styles.dialogHost}>
      <AlertDialog
        onDismissRequest={onKeep}
        colors={{ containerColor: colors.surfaceContainerHigh }}
      >
        <AlertDialog.Title>
          <ComposeText>{C.keepDataTitle}</ComposeText>
        </AlertDialog.Title>
        <AlertDialog.ConfirmButton>
          <TextButton
            onClick={onRemove}
            colors={{ contentColor: colors.error }}
          >
            <ComposeText>{C.remove}</ComposeText>
          </TextButton>
        </AlertDialog.ConfirmButton>
        <AlertDialog.DismissButton>
          <TextButton onClick={onKeep}>
            <ComposeText>{C.keep}</ComposeText>
          </TextButton>
        </AlertDialog.DismissButton>
      </AlertDialog>
    </PocketHost>
  );
}

const styles = StyleSheet.create({
  dialogHost: { position: "absolute", width: 1, height: 1 },
});
