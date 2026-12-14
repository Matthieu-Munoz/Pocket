// The sync mode's native dialogs (09-content § Confirmation dialogs):
// Compose dialogs with their own text buttons. _Activer la synchronisation ?_
// is a sheet in sync.md; a Compose dialog here (the closest themed native
// container: a sheet would host Pocket's button). The typed words
// (SUPPRIMER, RECOMMENCER) in Compose's outlined field, as the account's.
import {
  AlertDialog,
  Column,
  Text as ComposeText,
  OutlinedTextField,
  TextButton,
  useNativeState,
} from "@expo/ui/jetpack-compose";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { PocketHost } from "@/ui/system/PocketHost";
import { useTheme } from "@/ui/theme";
import { SYNC_MODE_COPY as C } from "./copy";

export function ConfirmDialog({
  title,
  body,
  confirm,
  destructive = false,
  onConfirm,
  onClose,
}: {
  title: string;
  body: string;
  confirm: string;
  destructive?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PocketHost style={styles.host}>
      <AlertDialog
        onDismissRequest={onClose}
        colors={{ containerColor: colors.surfaceContainerHigh }}
      >
        <AlertDialog.Title>
          <ComposeText>{title}</ComposeText>
        </AlertDialog.Title>
        <AlertDialog.Text>
          <ComposeText>{body}</ComposeText>
        </AlertDialog.Text>
        <AlertDialog.ConfirmButton>
          <TextButton
            onClick={onConfirm}
            colors={destructive ? { contentColor: colors.error } : undefined}
          >
            <ComposeText>{confirm}</ComposeText>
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

/** A deletion that only goes once its word is typed (SUPPRIMER, RECOMMENCER). */
export function TypedConfirmDialog({
  title,
  body,
  field,
  confirm,
  typed,
  onConfirm,
  onClose,
}: {
  title: string;
  body: string;
  /** _Écris SUPPRIMER pour confirmer_ */
  field: string;
  confirm: string;
  typed: (text: string) => boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [text, setText] = useState("");
  const initial = useNativeState("");
  return (
    <PocketHost style={styles.host}>
      <AlertDialog
        onDismissRequest={onClose}
        colors={{ containerColor: colors.surfaceContainerHigh }}
      >
        <AlertDialog.Title>
          <ComposeText>{title}</ComposeText>
        </AlertDialog.Title>
        <AlertDialog.Text>
          <Column verticalArrangement={{ spacedBy: 12 }}>
            <ComposeText>{body}</ComposeText>
            <OutlinedTextField
              singleLine
              value={initial}
              onValueChange={setText}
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
                <ComposeText>{field}</ComposeText>
              </OutlinedTextField.Label>
            </OutlinedTextField>
          </Column>
        </AlertDialog.Text>
        <AlertDialog.ConfirmButton>
          <TextButton
            onClick={onConfirm}
            enabled={typed(text)}
            colors={{ contentColor: colors.error }}
          >
            <ComposeText>{confirm}</ComposeText>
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

const styles = StyleSheet.create({
  host: { position: "absolute", width: 1, height: 1 },
});
