// The account's confirmations (settings.md § Compte Google; 09-content §
// Confirmation dialogs): _Se déconnecter ?_ by mode, _Supprimer ton compte ?_
// and _Supprimer aussi les données de ce téléphone ?_. A plain confirmation
// is Compose's dialog with its own text buttons. One that needs the typed
// word (_Écris SUPPRIMER pour confirmer_) is a form sheet with Pocket's field
// and one full-width primary button, no _Annuler_ (drag, back and the scrim
// dismiss it): a native dialog's actions can't be Pocket buttons, nor can it
// host Pocket's field (D31; audit item 16, decided 15 December).

import { Text as ComposeText, TextButton } from "@expo/ui/jetpack-compose";
import { space } from "@pocket/tokens";
import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { isConfirmWord } from "@/data/auth";
import { ConfirmDialog } from "@/ui/system/ConfirmDialog";
import { textStyle } from "../fonts";
import { Button } from "../system/Button";
import { FormSheet, SheetButton } from "../system/FormSheet";
import { TextField } from "../system/TextField";
import { useTheme } from "../theme";
import type { SignOutDialog as SignOutDialogView } from "./account-model";
import { ACCOUNT_COPY as C } from "./copy";

/** A text action in the sheet's body (_Exporter mes données_…). */
export type SheetLink = { label: string; onPress: () => void };

/**
 * The form sheet of a confirmation with the typed word: the title, the body,
 * its text actions, Pocket's field, then one full-width primary button,
 * enabled once the word matches.
 */
export function TypedConfirmSheet({
  title,
  body,
  links = [],
  field = C.typeToConfirm,
  matches = isConfirmWord,
  confirm,
  typed: held,
  onTyped: setHeld,
  onConfirm,
  onClose,
}: {
  title: string;
  body: readonly string[];
  links?: SheetLink[];
  /** _Écris SUPPRIMER pour confirmer_ (or _RECOMMENCER_'s). */
  field?: string;
  /** Whether the typed text is the word. */
  matches?: (text: string) => boolean;
  confirm: string;
  /** The typed text, when the caller holds it; else the sheet does. */
  typed?: string;
  onTyped?: (text: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [own, setOwn] = useState("");
  const typed = held ?? own;
  const onTyped = setHeld ?? setOwn;
  // The button closes the sheet (its slide down), then confirms: a caller
  // that drops the sheet in `onConfirm` doesn't rip it off the screen.
  // What was on it at the press is what is confirmed, whatever moves since.
  const confirmed = useRef<(() => void) | null>(null);
  return (
    <FormSheet
      title={title}
      dirty={false}
      prose
      onClose={() => (confirmed.current ?? onClose)()}
      action={(close) => (
        <SheetButton
          label={confirm}
          disabled={!matches(typed)}
          onPress={() => {
            confirmed.current = onConfirm;
            close();
          }}
        />
      )}
    >
      <View style={styles.body}>
        {body.map((paragraph) => (
          <Text
            key={paragraph}
            style={[
              textStyle("bodyMedium"),
              { color: colors.onSurfaceVariant },
            ]}
          >
            {paragraph}
          </Text>
        ))}
      </View>
      {links.map((link) => (
        <View key={link.label} style={styles.link}>
          <Button
            variant="text"
            flush="start"
            label={link.label}
            onPress={link.onPress}
          />
        </View>
      ))}
      <TextField
        label={field}
        value={typed}
        onChangeText={onTyped}
        inputProps={{ autoCapitalize: "characters", autoCorrect: false }}
      />
    </FormSheet>
  );
}

/**
 * _Se déconnecter ?_ (sync on; with unsent changes, the plain export and
 * `SUPPRIMER`) or _Se déconnecter et effacer ton budget ?_ (the data home).
 * The typed word goes to `signOut`, which refuses without it.
 */
export function SignOutDialog({
  dialog,
  onConfirm,
  onBackup,
  onExport,
  onShowWords,
  onClose,
}: {
  dialog: SignOutDialogView;
  onConfirm: (typed: string) => void;
  onBackup: () => void;
  onExport: () => void;
  /** _Voir mes mots_: from Réglages only. */
  onShowWords?: () => void;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  // The question changed under the word: it is typed for what is read now.
  const said = dialog.body.join("\n");
  const [typedFor, setTypedFor] = useState(said);
  if (typedFor !== said) {
    setTypedFor(said);
    setTyped("");
  }
  const links: SheetLink[] = [
    ...(dialog.showWords && onShowWords
      ? [{ label: dialog.showWords, onPress: onShowWords }]
      : []),
    ...(dialog.backup ? [{ label: dialog.backup, onPress: onBackup }] : []),
    ...(dialog.exportData
      ? [{ label: dialog.exportData, onPress: onExport }]
      : []),
  ];
  if (dialog.typed)
    return (
      <TypedConfirmSheet
        title={dialog.title}
        body={dialog.body}
        links={links}
        confirm={dialog.confirm}
        typed={typed}
        onTyped={setTyped}
        onConfirm={() => onConfirm(typed)}
        onClose={onClose}
      />
    );
  return (
    <ConfirmDialog
      title={dialog.title}
      body={dialog.body}
      content={links.map((link) => (
        <TextButton key={link.label} onClick={link.onPress}>
          <ComposeText>{link.label}</ComposeText>
        </TextButton>
      ))}
      confirm={dialog.confirm}
      destructive={dialog.confirmIsError}
      cancel={C.cancel}
      onConfirm={() => onConfirm(typed)}
      onClose={onClose}
    />
  );
}

/** _Supprimer ton compte ?_ with the typed confirmation: a form sheet. */
export function DeleteAccountDialog({
  onConfirm,
  onClose,
}: {
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  return (
    <TypedConfirmSheet
      title={C.deleteTitle}
      body={[C.deleteBody]}
      confirm={C.remove}
      typed={typed}
      onTyped={setTyped}
      onConfirm={onConfirm}
      onClose={onClose}
    />
  );
}

/** After the deletion request: _Garder_ (the default, dismissing keeps) or _Supprimer_. */
export function KeepDataDialog({
  failed,
  onRemove,
  onKeep,
}: {
  /** The last try removed nothing: said, _Supprimer_ tries again. */
  failed: boolean;
  onRemove: () => void;
  onKeep: () => void;
}) {
  return (
    <ConfirmDialog
      title={C.keepDataTitle}
      body={failed ? C.deleteFailed : undefined}
      confirm={C.remove}
      destructive
      cancel={C.keep}
      onConfirm={onRemove}
      onClose={onKeep}
    />
  );
}

const styles = StyleSheet.create({
  body: { gap: space[3] },
  link: { alignItems: "flex-start" },
});
