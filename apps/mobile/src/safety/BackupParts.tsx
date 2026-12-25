// The backup where Pocket offers it (backup.md § Entry points): Réglages ›
// Synchronisation with sync off (_Sauvegarde chiffrée_ and its date,
// _Sauvegarder maintenant_, _Restaurer une sauvegarde_), the close's last
// step (an outlined block above _Clôturer_), and the plain export's warning
// under _Mes données_. Sync on, every device is a copy: no backup rows, no
// block on the close.
import type { IsoDate } from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { router, useFocusEffect } from "expo-router";
import { type ReactNode, useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useRelaySync } from "@/data/local-store";
import { deviceToday } from "@/data/today";
import { phraseHref, wordsHref } from "@/keys/phrase-return";
import { currentKey } from "@/keys/services";
import { textStyle } from "@/ui/fonts";
import { SettingsRow } from "@/ui/settings/SettingsBlock";
import { Button } from "@/ui/system/Button";
import { Icon } from "@/ui/system/Icon";
import { useSnackbar } from "@/ui/system/snackbar";
import { useTheme } from "@/ui/theme";
import { backupRowValue, closeBackupLine } from "./backup-model";
import { NeedWordsError } from "./backup-save";
import { SAFETY_COPY as C } from "./copy";
import { backupHistory, saveBackup } from "./services";

/** Whether this Pocket is in `local` (sync off): the backup tools show. */
export function useSyncOff(): boolean {
  return useRelaySync().state === "local";
}

/** The day the last backup was saved (null: never); undefined while read. */
export function useLastBackup(): IsoDate | null | undefined {
  const [saved, setSaved] = useState<IsoDate | null | undefined>(undefined);
  useFocusEffect(
    useCallback(() => {
      // A previous Pocket's date or a slower read from before the latest
      // save must not overwrite the current result.
      let latest = 0;
      const read = () => {
        const request = ++latest;
        currentKey()
          .then((key) => (key ? backupHistory.read(key.pocketId) : null))
          .then(
            (day) => {
              if (request === latest) setSaved(day);
            },
            () => {
              if (request === latest) setSaved(null);
            },
          );
      };
      setSaved(undefined);
      read();
      const unsubscribe = backupHistory.subscribe(read);
      return () => {
        latest++;
        unsubscribe();
      };
    }, []),
  );
  return saved;
}

/**
 * _Sauvegarder maintenant_: the words first when they aren't noted (the
 * words' screen), then the system's picker; _Sauvegarde enregistrée_ once
 * saved, nothing when cancelled, the failure's snackbar otherwise.
 */
export function useSaveBackup(): { busy: boolean; save: () => void } {
  const snackbar = useSnackbar();
  const [busy, setBusy] = useState(false);
  const save = () => {
    if (busy) return;
    setBusy(true);
    saveBackupNow(snackbar).finally(() => setBusy(false));
  };
  return { busy, save };
}

/**
 * The save and its snackbar; the words first when they aren't noted, then,
 * once noted, back here and on with the save (`after=backup`,
 * keys/phrase-return.ts).
 */
export function saveBackupNow(snackbar: {
  show: (s: { message: string }) => void;
}): Promise<void> {
  return saveBackup().then(
    (outcome) => {
      if (outcome === "saved") snackbar.show({ message: C.saved });
    },
    (error: unknown) => {
      if (error instanceof NeedWordsError) {
        // Kept here, they are noted first; else the person types them.
        if (error.kept) {
          snackbar.show({ message: C.wordsFirst });
          router.push(phraseHref("backup"));
        } else router.push(wordsHref("backup"));
        return;
      }
      snackbar.show({ message: C.saveFailed });
    },
  );
}

/**
 * Réglages › Synchronisation's backup rows, sync off (sync.md § The section
 * in Réglages, sync off): placed by the section, under its switch.
 */
export function BackupRows(): ReactNode {
  const saved = useLastBackup();
  const { busy, save } = useSaveBackup();
  return (
    <>
      <SettingsRow
        label={C.backupRow}
        value={saved === undefined ? undefined : backupRowValue(saved)}
        testID="backup-last"
      />
      <SettingsRow
        label={C.saveNow}
        busy={busy}
        onPress={save}
        testID="backup-save"
      />
      <SettingsRow
        label={C.restoreRow}
        onPress={() => router.push("/restore")}
        testID="backup-restore"
      />
    </>
  );
}

/** Under _Mes données_: _Ce fichier est lisible par qui l’ouvre._ (bodySmall, pencil, `visibility`). */
export function PlainExportNote(): ReactNode {
  const { colors } = useTheme();
  return (
    <View style={styles.note}>
      <Icon
        name="visibility"
        color={colors.onSurfaceVariant}
        size={size.iconInline}
      />
      <Text
        style={[
          textStyle("bodySmall"),
          styles.noteText,
          { color: colors.onSurfaceVariant },
        ]}
      >
        {C.plainWarning}
      </Text>
    </View>
  );
}

/** The close's offer as drawn, from what it shows (tests render this). */
export function CloseBackupBlock({
  line,
  busy,
  onSave,
}: {
  line: string;
  busy: boolean;
  onSave: () => void;
}): ReactNode {
  const { colors } = useTheme();
  return (
    <View
      testID="close-backup"
      style={[styles.block, { borderColor: colors.outlineVariant }]}
    >
      <View style={styles.blockLine}>
        <Icon name="save" color={colors.onSurfaceVariant} />
        <Text
          style={[
            textStyle("bodyMedium"),
            styles.blockText,
            { color: colors.onSurface },
          ]}
        >
          {line}
        </Text>
      </View>
      <View style={styles.blockAction}>
        <Button
          variant="text"
          flush="start"
          label={C.saveNow}
          loading={busy}
          onPress={onSave}
          testID="close-backup-save"
        />
      </View>
    </View>
  );
}

/**
 * The close's last step, sync off (backup.md § Saving, month-close.md): the
 * last backup's age and _Sauvegarder maintenant_; its snackbar shows on the
 * close. Sync on: nothing.
 */
export function CloseBackupOffer(): ReactNode {
  const off = useSyncOff();
  const saved = useLastBackup();
  const { busy, save } = useSaveBackup();
  if (!off || saved === undefined) return null;
  return (
    <CloseBackupBlock
      line={closeBackupLine(saved, deviceToday())}
      busy={busy}
      onSave={save}
    />
  );
}

const styles = StyleSheet.create({
  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    paddingHorizontal: space[4],
  },
  noteText: { flexShrink: 1 },
  block: {
    // Outlined as the text fields are at rest.
    borderWidth: size.fieldBorder,
    borderRadius: corner.large,
    paddingStart: space[4],
    paddingEnd: space[2],
    paddingTop: space[3],
    paddingBottom: space[1],
    gap: space[1],
  },
  blockLine: { flexDirection: "row", alignItems: "flex-start", gap: space[4] },
  blockText: { flex: 1, paddingEnd: space[2] },
  blockAction: { alignItems: "flex-start", marginStart: size.icon + space[4] },
});
