// The keys' native dialogs (09-content § Confirmation dialogs): approving a
// scanned device, renaming one, changing the 12 words. Compose dialogs with their own text buttons;
// the rename field is Compose's outlined field and _Il a été perdu ou volé_
// Compose's checkbox (a native dialog can't host Pocket's React Native
// controls: the same gap as the account's typed word).
import {
  AlertDialog,
  Column,
  Checkbox as ComposeCheckbox,
  Text as ComposeText,
  OutlinedTextField,
  Row,
  TextButton,
  useNativeState,
} from "@expo/ui/jetpack-compose";
import { toggleable } from "@expo/ui/jetpack-compose/modifiers";
import { approveTitle, KEYS_COPY as C, revokeTitle } from "@pocket/shared";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { PocketHost } from "@/ui/system/PocketHost";
import { useTheme } from "@/ui/theme";

export function ApproveDialog({
  label,
  onApprove,
  onClose,
}: {
  /** The device the code's key belongs to; null: no device is named (never a guess). */
  label: string | null;
  onApprove: () => void;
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
          <ComposeText>{label ? approveTitle(label) : C.addDevice}</ComposeText>
        </AlertDialog.Title>
        <AlertDialog.Text>
          <Column verticalArrangement={{ spacedBy: 12 }}>
            <ComposeText>{C.approveOnlyNear}</ComposeText>
            <ComposeText>{C.approveBody}</ComposeText>
          </Column>
        </AlertDialog.Text>
        <AlertDialog.ConfirmButton>
          <TextButton onClick={onApprove}>
            <ComposeText>{C.approve}</ComposeText>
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

export function RenameDialog({
  label,
  onSave,
  onClose,
}: {
  label: string;
  onSave: (label: string) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [text, setText] = useState(label);
  const initial = useNativeState(label);
  const trimmed = text.trim();
  return (
    <PocketHost style={styles.host}>
      <AlertDialog
        onDismissRequest={onClose}
        colors={{ containerColor: colors.surfaceContainerHigh }}
      >
        <AlertDialog.Title>
          <ComposeText>{C.rename}</ComposeText>
        </AlertDialog.Title>
        <AlertDialog.Text>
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
              <ComposeText>{C.deviceName}</ComposeText>
            </OutlinedTextField.Label>
          </OutlinedTextField>
        </AlertDialog.Text>
        <AlertDialog.ConfirmButton>
          <TextButton
            onClick={() => onSave(trimmed)}
            enabled={trimmed.length > 0 && trimmed.length <= 40}
          >
            <ComposeText>{C.save}</ComposeText>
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

export function RevokeDialog({
  label,
  onRevoke,
  onClose,
}: {
  label: string;
  onRevoke: (lost: boolean) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [lost, setLost] = useState(false);
  return (
    <PocketHost style={styles.host}>
      <AlertDialog
        onDismissRequest={onClose}
        colors={{ containerColor: colors.surfaceContainerHigh }}
      >
        <AlertDialog.Title>
          <ComposeText>{revokeTitle(label)}</ComposeText>
        </AlertDialog.Title>
        <AlertDialog.Text>
          <Column verticalArrangement={{ spacedBy: 12 }}>
            <ComposeText>{C.revokeBody}</ComposeText>
            {/* The whole row toggles it, its words included (a checkbox's
                label is part of its target). */}
            <Row
              verticalAlignment="center"
              modifiers={[
                toggleable(lost, () => setLost(!lost), { role: "checkbox" }),
              ]}
            >
              <ComposeCheckbox
                value={lost}
                colors={{
                  checkedColor: colors.primary,
                  uncheckedColor: colors.onSurfaceVariant,
                  checkmarkColor: colors.onPrimary,
                }}
              />
              <ComposeText>{C.lostOrStolen}</ComposeText>
            </Row>
            <ComposeText>{C.lostOrStolenHelp}</ComposeText>
          </Column>
        </AlertDialog.Text>
        <AlertDialog.ConfirmButton>
          <TextButton
            onClick={() => onRevoke(lost)}
            colors={{ contentColor: colors.error }}
          >
            <ComposeText>{C.revokeAction}</ComposeText>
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

/** _Changer tes 12 mots ?_ (recovery-phrase.md § Changing them). */
export function ChangeWordsDialog({
  onChange,
  onClose,
}: {
  onChange: () => void;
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
          <ComposeText>{C.changeWordsTitle}</ComposeText>
        </AlertDialog.Title>
        <AlertDialog.Text>
          <ComposeText>{C.changeWordsBody}</ComposeText>
        </AlertDialog.Text>
        <AlertDialog.ConfirmButton>
          <TextButton onClick={onChange}>
            <ComposeText>{C.change}</ComposeText>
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
