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
import {
  approveTitle,
  KEYS_COPY as C,
  DEVICE_LABEL_MAX,
  revokeTitle,
} from "@pocket/shared";
import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";
import { ConfirmDialog } from "@/ui/system/ConfirmDialog";
import { useTheme } from "@/ui/theme";
import { setCoversRefused } from "../../modules/pocket-secure";
import { keysErrorNote } from "./error-note";

/** Time to read a dialog that opened by itself before _Ajouter_ can be tapped. */
export const APPROVE_AFTER_MS = 1_500;
/** The dialog's own window comes after its first frame: the touch filter is asked for it again. */
export const COVERS_AGAIN_MS = [100, 500];

export function ApproveDialog({
  label,
  fromLink = false,
  onApprove,
  onClose,
}: {
  /** The device the code's key belongs to. */
  label: string;
  /** Opened by a link, not by the person: _Ajouter_ waits until it can be read. */
  fromLink?: boolean;
  onApprove: () => void;
  onClose: () => void;
}) {
  const [ready, setReady] = useState(!fromLink);
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setReady(true), APPROVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [ready]);
  // While it shows, no other app draws over Pocket, nor passes a touch on.
  // Again once the dialog's window is there, which the first call can't see,
  // and once _Ajouter_ is active.
  // biome-ignore lint/correctness/useExhaustiveDependencies: asked again when it is active
  useEffect(() => {
    void setCoversRefused(true);
    const again = COVERS_AGAIN_MS.map((ms) =>
      setTimeout(() => void setCoversRefused(true), ms),
    );
    return () => {
      for (const timer of again) clearTimeout(timer);
      void setCoversRefused(false);
    };
  }, [ready]);
  return (
    <ConfirmDialog
      title={approveTitle(label)}
      body={[C.approveOnlyNear, C.approveBody]}
      confirm={C.approve}
      confirmEnabled={ready}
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
  /** Rejects with what the dialog says, the name kept. */
  onSave: (label: string) => Promise<void>;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [text, setText] = useState(label);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const initial = useNativeState(label);
  const trimmed = text.trim();
  const valid = trimmed.length > 0 && trimmed.length <= DEVICE_LABEL_MAX;
  const save = () => {
    if (!valid || busy) return;
    setBusy(true);
    setNote(null);
    onSave(trimmed).catch((error: unknown) => {
      const said = keysErrorNote(error);
      setBusy(false);
      setNote(said);
      AccessibilityInfo.announceForAccessibility(said);
    });
  };
  return (
    <ConfirmDialog
      title={C.rename}
      content={
        <OutlinedTextField
          singleLine
          value={initial}
          onValueChange={setText}
          isError={note !== null}
          colors={{
            focusedIndicatorColor: colors.primary,
            unfocusedIndicatorColor: colors.outline,
            errorIndicatorColor: colors.error,
            errorLabelColor: colors.error,
            errorSupportingTextColor: colors.error,
            errorCursorColor: colors.primary,
            errorTextColor: colors.onSurface,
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
          {note ? (
            <OutlinedTextField.SupportingText>
              <ComposeText>{note}</ComposeText>
            </OutlinedTextField.SupportingText>
          ) : null}
        </OutlinedTextField>
      }
      confirm={C.save}
      confirmEnabled={valid && !busy}
      cancel={C.cancel}
      onConfirm={save}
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
