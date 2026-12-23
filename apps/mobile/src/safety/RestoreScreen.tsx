// _Restaurer une sauvegarde_ (backup.md § Restoring; Android `/restore`):
// step 1 opens Android's document picker and shows the file chosen (or that
// it isn't a backup), step 2 is the 12-word entry (pairing.md § J’ai mes 12
// mots), then _Restaurer_: _Restauration… 42 %_ with a determinate bar and
// nothing to tap (no `close`, and back, the key or the gesture, held), then
// Home with the backup's budget. `close` goes back with nothing changed.

import { space } from "@pocket/tokens";
import { router, usePreventRemove } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import {
  AccessibilityInfo,
  BackHandler,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  useDiscardWords,
  useWordEntry,
  type WordEntry,
  WordFields,
} from "@/keys/WordFields";
import { textStyle } from "@/ui/fonts";
import { SettingsBlock, SettingsRow } from "@/ui/settings/SettingsBlock";
import { Arrival, Arrive } from "@/ui/system/Arrive";
import { BottomBar } from "@/ui/system/BottomBar";
import { Button } from "@/ui/system/Button";
import { CrossFade } from "@/ui/system/CrossFade";
import { FormError } from "@/ui/system/FormError";
import { ProgressFill } from "@/ui/system/ProgressFill";
import { Screen, ScreenScrollView } from "@/ui/system/Screen";
import { useTheme } from "@/ui/theme";
import { SAFETY_COPY as C } from "./copy";
import { pickedFileNote, restoreNote, restoringText } from "./restore-model";
import { pickBackupFile, restoreFromFile } from "./services";

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

type Picked = { name: string; bytes: Uint8Array };

export function RestoreScreen() {
  const [file, setFile] = useState<Picked | null>(null);
  const [fileNote, setFileNote] = useState<string | null>(null);
  const words = useWordEntry();
  const [wordsNote, setWordsNote] = useState<string | null>(null);
  const [pageNote, setPageNote] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [restored, setRestored] = useState(false);
  const restoring = progress !== null;
  // Restoring, back is held by RestoreContent instead.
  const discard = useDiscardWords(words.any && !restoring && !restored);

  // Home once the hold on leaving is lifted (RestoreContent, a layout
  // effect: before this one).
  useEffect(() => {
    if (restored) router.replace("/");
  }, [restored]);

  const pick = () => {
    if (restoring) return;
    pickBackupFile().then(
      (picked) => {
        if (!picked) return;
        setFile(picked);
        const note = pickedFileNote(picked.bytes);
        setFileNote(note);
        if (note) AccessibilityInfo.announceForAccessibility(note);
      },
      () => setPageNote(C.notBackup),
    );
  };

  const restore = () => {
    if (restoring) return;
    setPageNote(null);
    setWordsNote(null);
    // No file yet: the picker first; a file that isn't one stays said.
    if (!file) {
      pick();
      return;
    }
    if (fileNote) return;
    const phrase = words.check();
    if (!phrase) return;
    setProgress(0);
    AccessibilityInfo.announceForAccessibility(restoringText(0));
    restoreFromFile(file.bytes, phrase, setProgress).then(
      () => {
        AccessibilityInfo.announceForAccessibility(restoringText(1));
        setRestored(true);
      },
      (error: unknown) => {
        setProgress(null);
        const note = restoreNote(error);
        if (note.at === "file") setFileNote(note.text);
        else if (note.at === "words") setWordsNote(note.text);
        else setPageNote(note.text);
        AccessibilityInfo.announceForAccessibility(note.text);
      },
    );
  };

  return (
    <>
      <RestoreContent
        fileName={file?.name ?? null}
        fileNote={fileNote}
        words={words}
        wordsNote={wordsNote}
        pageNote={pageNote}
        progress={progress}
        restored={restored}
        onPick={pick}
        onRestore={restore}
        onClose={leave}
      />
      {discard}
    </>
  );
}

export type RestoreContentProps = {
  fileName: string | null;
  fileNote: string | null;
  words: WordEntry;
  wordsNote: string | null;
  pageNote: string | null;
  /** 0–1 while restoring; null before. */
  progress: number | null;
  /** Restored: Home replaces the screen. */
  restored: boolean;
  onPick: () => void;
  onRestore: () => void;
  onClose: () => void;
};

/** The screen from what it shows (tests render this). */
export function RestoreContent(p: RestoreContentProps): ReactNode {
  const { colors } = useTheme();
  const restoring = p.progress !== null;
  // Restoring, nothing to tap (backup.md § States): back, the key or the
  // gesture, does nothing until it is done. The navigator's hold covers a
  // screen it can pop; the back listener, one it can't (the first route,
  // where back would leave Pocket).
  const holding = restoring && !p.restored;
  usePreventRemove(holding);
  useEffect(() => {
    if (!holding) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, [holding]);
  const picked = p.fileName !== null && p.fileNote === null;
  const heading = [textStyle("titleMedium"), { color: colors.onSurface }];
  return (
    <Screen
      title={C.restoreTitle}
      navIcon="close"
      onBack={restoring ? undefined : p.onClose}
    >
      <ScreenScrollView contentContainerStyle={styles.content}>
        <Arrival>
          <View accessibilityRole="list" style={styles.steps}>
            <Arrive index={0} style={styles.step}>
              <SettingsBlock>
                <SettingsRow
                  testID="restore-file"
                  icon={picked ? "check_circle" : "upload_file"}
                  label={`1. ${C.stepFile}`}
                  value={p.fileName}
                  spoken={
                    picked
                      ? `1. ${C.stepFile}, fait, ${p.fileName}`
                      : `1. ${C.stepFile}`
                  }
                  disabled={restoring}
                  onPress={p.onPick}
                />
              </SettingsBlock>
              <FormError gap={styles.step.gap} message={p.fileNote} />
            </Arrive>
            <Arrive index={1} style={styles.step}>
              <Text accessibilityRole="header" style={heading}>
                {`2. ${C.stepWords}`}
              </Text>
              <Text
                style={[
                  textStyle("bodySmall"),
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {C.wordsHint}
              </Text>
              <WordFields entry={p.words} disabled={restoring} />
              <FormError gap={styles.step.gap} message={p.wordsNote} />
            </Arrive>
          </View>
          <FormError
            gap={styles.content.gap}
            message={p.pageNote}
            icon="cloud_off"
          />
        </Arrival>
      </ScreenScrollView>
      <BottomBar>
        <CrossFade value={restoring ? "progress" : "button"} quiet>
          {restoring ? (
            <RestoreProgress fraction={p.progress ?? 0} />
          ) : (
            <Button
              variant="primary"
              label={C.restore}
              onPress={p.onRestore}
              fullWidth
              testID="restore-submit"
            />
          )}
        </CrossFade>
      </BottomBar>
    </Screen>
  );
}

/** _Restauration… 42 %_ over a determinate bar; announced at start and end (the screen does). */
function RestoreProgress({ fraction }: { fraction: number }) {
  const { colors } = useTheme();
  const text = restoringText(fraction);
  const now = Math.max(0, Math.min(100, Math.floor(fraction * 100)));
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={text}
      accessibilityValue={{ min: 0, max: 100, now }}
      style={styles.progress}
      testID="restore-progress"
    >
      <Text style={[textStyle("titleMedium"), { color: colors.onSurface }]}>
        {text}
      </Text>
      <View
        style={[
          styles.track,
          { backgroundColor: colors.surfaceContainerHighest },
        ]}
      >
        <ProgressFill percent={now} color={colors.primary} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[4] },
  steps: { gap: space[6] },
  step: { gap: space[3] },
  progress: { gap: space[3], paddingVertical: space[2] },
  track: { height: space[1], borderRadius: space[1], overflow: "hidden" },
});
