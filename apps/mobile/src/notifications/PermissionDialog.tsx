// The explanation before Android's permission prompt (patterns.md §
// Permission, step 1): a native alert dialog over Home with its own text
// buttons, _Activer les rappels_ and _Pas maintenant_. Back and a scrim tap
// are _Pas maintenant_; Pocket doesn't ask again on its own.
import {
  AlertDialog,
  Text as ComposeText,
  TextButton,
} from "@expo/ui/jetpack-compose";
import { NOTIFICATIONS_COPY } from "@pocket/shared";
import { StyleSheet } from "react-native";
import { PocketHost } from "@/ui/system/PocketHost";
import { useTheme } from "@/ui/theme";

const COPY = NOTIFICATIONS_COPY.permission;

export function PermissionDialog({
  onEnable,
  onLater,
}: {
  onEnable: () => void;
  onLater: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PocketHost style={styles.dialogHost}>
      <AlertDialog
        onDismissRequest={onLater}
        colors={{ containerColor: colors.surfaceContainerHigh }}
      >
        <AlertDialog.Title>
          <ComposeText>{COPY.title}</ComposeText>
        </AlertDialog.Title>
        <AlertDialog.Text>
          <ComposeText>{COPY.body}</ComposeText>
        </AlertDialog.Text>
        <AlertDialog.ConfirmButton>
          <TextButton onClick={onEnable}>
            <ComposeText>{COPY.enable}</ComposeText>
          </TextButton>
        </AlertDialog.ConfirmButton>
        <AlertDialog.DismissButton>
          <TextButton onClick={onLater}>
            <ComposeText>{COPY.later}</ComposeText>
          </TextButton>
        </AlertDialog.DismissButton>
      </AlertDialog>
    </PocketHost>
  );
}

const styles = StyleSheet.create({
  dialogHost: { position: "absolute", width: 1, height: 1 },
});
