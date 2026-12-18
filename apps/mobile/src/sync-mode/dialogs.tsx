// The sync mode's sheets (sync.md; D31), their content React Native:
// _Activer la synchronisation ?_ (`sync_lock`, one full-width primary
// _Activer_; drag, back and the scrim cancel) and _Je n’ai plus ce
// téléphone_'s two ways. Its confirmations are `system/ConfirmDialog`, and
// the typed words (SUPPRIMER, RECOMMENCER) `TypedConfirmSheet`.
import { space } from "@pocket/tokens";
import { StyleSheet, Text } from "react-native";
import { textStyle } from "@/ui/fonts";
import { SettingsRow } from "@/ui/settings/SettingsBlock";
import { Button } from "@/ui/system/Button";
import { InfoSheet } from "@/ui/system/InfoSheet";
import { useTheme } from "@/ui/theme";
import { SYNC_MODE_COPY as C, freshHelp } from "./copy";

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
