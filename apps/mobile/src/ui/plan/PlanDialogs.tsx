// Plan's native confirmation dialogs (09-content § Confirmation dialogs),
// shared by Plan's list and the line editor, which both open the line's menu
// (audit P4): a two-button confirmation (_Archiver « Sorties » et ses 2
// lignes ?_) and the line delete dialog with its operation count.
import {
  AlertDialog,
  Text as ComposeText,
  Row,
  TextButton,
} from "@expo/ui/jetpack-compose";
import type { Line } from "@pocket/shared";
import { StyleSheet } from "react-native";
import { PocketHost } from "../system/PocketHost";
import { useTheme } from "../theme";
import { PLAN_COPY as C } from "./copy";
import { deleteLineBody, deleteLineTitle } from "./plan-copy";

/** A two-button confirmation (09-content § Confirmation dialogs). */
export function ConfirmDialog({
  title,
  confirm,
  cancel,
  onConfirm,
  onClose,
}: {
  title: string;
  confirm: string;
  cancel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PocketHost style={styles.dialogHost}>
      <AlertDialog
        onDismissRequest={onClose}
        colors={{ containerColor: colors.surfaceContainerHigh }}
      >
        <AlertDialog.Title>
          <ComposeText>{title}</ComposeText>
        </AlertDialog.Title>
        <AlertDialog.ConfirmButton>
          <TextButton onClick={onConfirm}>
            <ComposeText>{confirm}</ComposeText>
          </TextButton>
        </AlertDialog.ConfirmButton>
        <AlertDialog.DismissButton>
          <TextButton onClick={onClose}>
            <ComposeText>{cancel}</ComposeText>
          </TextButton>
        </AlertDialog.DismissButton>
      </AlertDialog>
    </PocketHost>
  );
}

/**
 * _Supprimer « Courses » ?_ (09-content § Confirmation dialogs): the body
 * with the count, _Archiver_ and _Supprimer_ (error) as the confirm side,
 * _Annuler_ the dismiss side and the result of dismissing.
 */
export function DeleteDialog({
  line,
  count,
  onClose,
  onArchive,
  onDelete,
}: {
  line: Line;
  count: number;
  onClose: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PocketHost style={styles.dialogHost}>
      <AlertDialog
        onDismissRequest={onClose}
        colors={{ containerColor: colors.surfaceContainerHigh }}
      >
        <AlertDialog.Title>
          <ComposeText>{deleteLineTitle(line.name)}</ComposeText>
        </AlertDialog.Title>
        <AlertDialog.Text>
          <ComposeText>{deleteLineBody(count)}</ComposeText>
        </AlertDialog.Text>
        <AlertDialog.ConfirmButton>
          <Row>
            <TextButton onClick={onArchive}>
              <ComposeText>{C.archive}</ComposeText>
            </TextButton>
            <TextButton
              onClick={onDelete}
              colors={{ contentColor: colors.error }}
            >
              <ComposeText>{C.remove}</ComposeText>
            </TextButton>
          </Row>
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
  dialogHost: { position: "absolute", width: 1, height: 1 },
});
