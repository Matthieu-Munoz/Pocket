// The sync mode's native containers (09-content § Confirmation dialogs;
// sync.md): Compose dialogs with their own text buttons; the typed words
// (SUPPRIMER, RECOMMENCER) in a form sheet with Pocket's field, as the
// account's (audit item 16); and two sheets, their content React Native (D31): _Activer la
// synchronisation ?_ (`sync_lock`, one full-width primary _Activer_; drag,
// back and the scrim cancel) and _Je n’ai plus ce téléphone_'s two ways.
import {
  AlertDialog,
  Text as ComposeText,
  TextButton,
} from "@expo/ui/jetpack-compose";
import { space } from "@pocket/tokens";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";
import { TypedConfirmSheet } from "@/ui/account/AccountDialogs";
import { textStyle } from "@/ui/fonts";
import { SettingsRow } from "@/ui/settings/SettingsBlock";
import { Button } from "@/ui/system/Button";
import { InfoSheet } from "@/ui/system/InfoSheet";
import { PocketHost } from "@/ui/system/PocketHost";
import { useTheme } from "@/ui/theme";
import { SYNC_MODE_COPY as C, freshHelp } from "./copy";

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

/**
 * A deletion that only goes once its word is typed (SUPPRIMER, RECOMMENCER):
 * a form sheet with Pocket's field and one primary button, never a dialog
 * (audit item 16, decided 15 December; system-components § Dialogs).
 */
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
  const [text, setText] = useState("");
  return (
    <TypedConfirmSheet
      title={title}
      body={[body]}
      field={field}
      matches={typed}
      confirm={confirm}
      typed={text}
      onTyped={setText}
      onConfirm={onConfirm}
      onClose={onClose}
    />
  );
}

/** _Activer la synchronisation ?_ (sync.md § Turning sync on, step 1). */
export function TurnOnSheet({
  onConfirm,
  onClose,
}: {
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  return (
    <InfoSheet
      icon="sync_lock"
      title={C.onTitle}
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          fullWidth
          label={C.turnOn}
          onPress={onConfirm}
        />
      }
    >
      {() => (
        <Text
          style={[
            textStyle("bodyLarge"),
            styles.padded,
            { color: colors.onSurface },
          ]}
        >
          {C.onBody}
        </Text>
      )}
    </InfoSheet>
  );
}

/** _Je n’ai plus ce téléphone_ (sync.md § The data-home screen): two ways. */
export function NoPhoneSheet({
  label,
  onRestore,
  onFresh,
  onClose,
}: {
  label: string;
  onRestore: () => void;
  onFresh: () => void;
  onClose: () => void;
}) {
  return (
    <InfoSheet title={C.noPhone} onClose={onClose}>
      {() => (
        <>
          <SettingsRow
            icon="settings_backup_restore"
            label={C.restore}
            value={C.restoreHelp}
            onPress={onRestore}
          />
          <SettingsRow
            icon="restart_alt"
            label={C.fresh}
            value={freshHelp(label)}
            onPress={onFresh}
          />
        </>
      )}
    </InfoSheet>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", width: 1, height: 1 },
  padded: { paddingHorizontal: space[6] },
});
