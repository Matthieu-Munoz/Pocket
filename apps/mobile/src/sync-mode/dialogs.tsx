// The sync mode's native containers (09-content § Confirmation dialogs;
// sync.md): Compose dialogs with their own text buttons, the typed words
// (SUPPRIMER, RECOMMENCER) in Compose's outlined field, as the account's;
// and two sheets, their content React Native (D31): _Activer la
// synchronisation ?_ (`sync_lock`, one full-width primary _Activer_; drag,
// back and the scrim cancel) and _Je n’ai plus ce téléphone_'s two ways.
import {
  AlertDialog,
  Column,
  Text as ComposeText,
  ModalBottomSheet,
  OutlinedTextField,
  RNHostView,
  TextButton,
  useNativeState,
} from "@expo/ui/jetpack-compose";
import { space } from "@pocket/tokens";
import { type ReactNode, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { textStyle } from "@/ui/fonts";
import { SettingsRow } from "@/ui/settings/SettingsBlock";
import { Button } from "@/ui/system/Button";
import { Icon } from "@/ui/system/Icon";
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

function Sheet({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  return (
    <PocketHost style={styles.sheetHost} pointerEvents="none">
      <ModalBottomSheet
        onDismissRequest={onClose}
        containerColor={colors.surfaceContainerLow}
        skipPartiallyExpanded
      >
        <RNHostView matchContents={{ vertical: true }}>
          <View style={[styles.sheet, { width }]}>{children}</View>
        </RNHostView>
      </ModalBottomSheet>
    </PocketHost>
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
    <Sheet onClose={onClose}>
      <View style={styles.padded}>
        <Icon name="sync_lock" color={colors.onSurfaceVariant} />
        <Text
          accessibilityRole="header"
          style={[textStyle("headlineSmall"), { color: colors.onSurface }]}
        >
          {C.onTitle}
        </Text>
        <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
          {C.onBody}
        </Text>
      </View>
      <View style={styles.action}>
        <Button
          variant="primary"
          fullWidth
          label={C.turnOn}
          onPress={onConfirm}
        />
      </View>
    </Sheet>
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
  const { colors } = useTheme();
  return (
    <Sheet onClose={onClose}>
      <Text
        accessibilityRole="header"
        style={[
          textStyle("headlineSmall"),
          styles.padded,
          { color: colors.onSurface },
        ]}
      >
        {C.noPhone}
      </Text>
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
    </Sheet>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", width: 1, height: 1 },
  sheetHost: { position: "absolute", width: 0, height: 0 },
  sheet: { paddingBottom: space[4], gap: space[2] },
  padded: { paddingHorizontal: space[6], gap: space[3] },
  action: { paddingHorizontal: space[4], paddingTop: space[4] },
});
