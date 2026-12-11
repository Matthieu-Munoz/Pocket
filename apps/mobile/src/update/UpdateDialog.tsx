// The launch dialog (patterns.md § App update (Android), step 1): a native
// alert dialog with its own text buttons, _Installer_ and _Plus tard_. Back
// and a scrim tap are _Plus tard_: the dialog comes back for the next build.
import {
  AlertDialog,
  Text as ComposeText,
  TextButton,
} from "@expo/ui/jetpack-compose";
import { UPDATE_COPY } from "@pocket/shared";
import { StyleSheet } from "react-native";
import { PocketHost } from "@/ui/system/PocketHost";
import { useTheme } from "@/ui/theme";

export function UpdateDialog({
  onInstall,
  onLater,
}: {
  onInstall: () => void;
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
          <ComposeText>{UPDATE_COPY.dialogTitle}</ComposeText>
        </AlertDialog.Title>
        <AlertDialog.Text>
          <ComposeText>{UPDATE_COPY.dialogBody}</ComposeText>
        </AlertDialog.Text>
        <AlertDialog.ConfirmButton>
          <TextButton onClick={onInstall}>
            <ComposeText>{UPDATE_COPY.install}</ComposeText>
          </TextButton>
        </AlertDialog.ConfirmButton>
        <AlertDialog.DismissButton>
          <TextButton onClick={onLater}>
            <ComposeText>{UPDATE_COPY.later}</ComposeText>
          </TextButton>
        </AlertDialog.DismissButton>
      </AlertDialog>
    </PocketHost>
  );
}

const styles = StyleSheet.create({
  dialogHost: { position: "absolute", width: 1, height: 1 },
});
