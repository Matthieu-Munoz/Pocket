// The keys' native dialogs (09-content § Confirmation dialogs): approving a
// scanned device, renaming one, changing the 12 words. Compose dialogs with their own text buttons;
// the rename field is Compose's outlined field and _Il a été perdu ou volé_
// Compose's checkbox (a native dialog can't host Pocket's React Native
// controls: the same gap as the account's typed word).

import {
  Checkbox as ComposeCheckbox,
  Text as ComposeText,
  OutlinedTextField,
  Row,
  useNativeState,
} from "@expo/ui/jetpack-compose";
import { toggleable } from "@expo/ui/jetpack-compose/modifiers";
import { approveTitle, KEYS_COPY as C, revokeTitle } from "@pocket/shared";
import { useState } from "react";
import { ConfirmDialog } from "@/ui/system/ConfirmDialog";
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
  return (
    <ConfirmDialog
      title={label ? approveTitle(label) : C.addDevice}
      body={[C.approveOnlyNear, C.approveBody]}
      confirm={C.approve}
      cancel={C.cancel}
      onConfirm={onApprove}
      onClose={onClose}
    />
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
    <ConfirmDialog
      title={C.rename}
      content={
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
      }
      confirm={C.save}
      confirmEnabled={trimmed.length > 0 && trimmed.length <= 40}
      cancel={C.cancel}
      onConfirm={() => onSave(trimmed)}
      onClose={onClose}
    />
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
    <ConfirmDialog
      title={revokeTitle(label)}
      body={C.revokeBody}
      content={
        <>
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
        </>
      }
      confirm={C.revokeAction}
      destructive
      cancel={C.cancel}
      onConfirm={() => onRevoke(lost)}
      onClose={onClose}
    />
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
  return (
    <ConfirmDialog
      title={C.changeWordsTitle}
      body={C.changeWordsBody}
      confirm={C.change}
      cancel={C.cancel}
      onConfirm={onChange}
      onClose={onClose}
    />
  );
}
