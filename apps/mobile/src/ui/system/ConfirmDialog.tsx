// The one confirmation dialog (09-content § Confirmation dialogs;
// system-components § Dialogs, audit RC27/AS-14): a Compose AlertDialog on
// `surfaceContainerHigh` with its own text buttons, never a Pocket button.
// The confirm side holds the action (in `error` when it destroys) and, when
// there is one, an alternative before it (_Archiver_ beside _Supprimer_);
// the dismiss side is _Annuler_ or the safe choice, and dismissing the
// dialog does what it does. A deletion that needs a typed word is a form
// sheet (`TypedConfirmSheet`), never this.
import {
  AlertDialog,
  Column,
  Text as ComposeText,
  Row,
  TextButton,
} from "@expo/ui/jetpack-compose";
import { space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import { COPY } from "../copy";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { PocketHost } from "./PocketHost";

/** M3's dialog headline, in Pocket's text cut (the body keeps body size). */
const TITLE = textStyle("headlineSmall");

export type ConfirmDialogProps = {
  title: string;
  /** One paragraph, or several 12dp apart. */
  body?: string | readonly string[];
  /** Native content under the body (a Compose field, a checkbox row). */
  content?: ReactNode;
  confirm: string;
  /** The dismiss side's label (_Annuler_, _Plus tard_, _Garder_). */
  cancel: string;
  /** The confirm label in `error`: the action destroys something. */
  destructive?: boolean;
  /** The confirm button can't be pressed yet (an empty name). */
  confirmEnabled?: boolean;
  /** A second action on the confirm side, before it. */
  alternative?: { label: string; onPress: () => void };
  onConfirm: () => void;
  /** The dismiss button, back and a tap outside. */
  onClose: () => void;
};

export function ConfirmDialog({
  title,
  body,
  content,
  confirm,
  cancel,
  destructive = false,
  confirmEnabled = true,
  alternative,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const { colors } = useTheme();
  const paragraphs = body === undefined ? [] : [body].flat();
  const confirmButton = (
    <TextButton
      onClick={onConfirm}
      enabled={confirmEnabled}
      colors={destructive ? { contentColor: colors.error } : undefined}
    >
      <ComposeText>{confirm}</ComposeText>
    </TextButton>
  );
  return (
    <PocketHost style={styles.host}>
      <AlertDialog
        onDismissRequest={onClose}
        colors={{ containerColor: colors.surfaceContainerHigh }}
      >
        <AlertDialog.Title>
          <ComposeText style={TITLE}>{title}</ComposeText>
        </AlertDialog.Title>
        {paragraphs.length || content ? (
          <AlertDialog.Text>
            {paragraphs.length === 1 && !content ? (
              <ComposeText>{paragraphs[0]}</ComposeText>
            ) : (
              <Column verticalArrangement={{ spacedBy: space[3] }}>
                {paragraphs.map((paragraph) => (
                  <ComposeText key={paragraph}>{paragraph}</ComposeText>
                ))}
                {content}
              </Column>
            )}
          </AlertDialog.Text>
        ) : null}
        <AlertDialog.ConfirmButton>
          {alternative ? (
            <Row>
              <TextButton onClick={alternative.onPress}>
                <ComposeText>{alternative.label}</ComposeText>
              </TextButton>
              {confirmButton}
            </Row>
          ) : (
            confirmButton
          )}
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
 * _Abandonner les modifications ?_ on leaving a form with changes:
 * _Continuer l’édition_ is the default and what dismissing does.
 */
export function DiscardDialog({
  onDiscard,
  onKeep,
}: {
  onDiscard: () => void;
  onKeep: () => void;
}) {
  return (
    <ConfirmDialog
      title={COPY.discard.title}
      confirm={COPY.discard.confirm}
      cancel={COPY.discard.keep}
      destructive
      onConfirm={onDiscard}
      onClose={onKeep}
    />
  );
}

const styles = StyleSheet.create({
  // The native dialog's invisible anchor: Compose draws the dialog itself.
  host: { position: "absolute", width: 1, height: 1 },
});
