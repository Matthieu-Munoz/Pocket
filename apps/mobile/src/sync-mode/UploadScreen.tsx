// _Envoi chiffré de tes données… 42 %_ (sync.md § Turning it back on): the
// upload from the data home, resumable (the watcher brings a killed one
// back here at the next launch). `?keep=1`: the old phone's _Garder les
// données de cet appareil_ (it becomes the home first). New words go to
// the 12 words' first showing; else back to Réglages. Nothing to tap while
// it runs: back, the key or the gesture, does nothing until it is done or
// has failed (the 7c walk: back left mid-upload, then its end pulled the
// person onto the new words from wherever they had gone).

import { space } from "@pocket/tokens";
import { useLocalSearchParams, usePreventRemove } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  BackHandler,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Page, Para } from "@/keys/parts";
import { textStyle } from "@/ui/fonts";
import { Button } from "@/ui/system/Button";
import { ProgressFill } from "@/ui/system/ProgressFill";
import { Reveal } from "@/ui/system/Reveal";
import { useSnackbar } from "@/ui/system/snackbar";
import { useTheme } from "@/ui/theme";
import { appNav } from "./app-nav";
import { SYNC_MODE_COPY as C, uploadProgress } from "./copy";
import { AnotherEnvelopeError } from "./flows";
import { leaveUpload, toElsewhere } from "./nav";
import { keepThisPhoneData, turnOnHere } from "./services";

export function UploadScreen() {
  const { keep } = useLocalSearchParams<{ keep?: string }>();
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  // Where the screen goes once done; it leaves after the hold lifts (a held
  // screen can't be replaced).
  const [exit, setExit] = useState<
    | { to: "done"; newWords: boolean; keep: boolean }
    | { to: "elsewhere" }
    | null
  >(null);
  const running = useRef(false);
  const holding = !failed && exit === null;
  usePreventRemove(holding, () => {});
  useEffect(() => {
    if (!holding) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, [holding]);
  useEffect(() => {
    if (exit === null) return;
    if (exit.to === "elsewhere") toElsewhere(appNav);
    else leaveUpload(appNav, exit);
  }, [exit]);

  const run = () => {
    if (running.current) return;
    running.current = true;
    setFailed(false);
    // Announced at start and at the end (the snackbar, or the failure's
    // live line), not at each percent (sync.md § Accessibility, MF-2).
    AccessibilityInfo.announceForAccessibility(C.uploadName);
    const upload = keep === "1" ? keepThisPhoneData : turnOnHere;
    upload(setProgress).then(
      ({ newWords }) => {
        running.current = false;
        snackbar.show({ message: C.turnedOn });
        setExit({
          to: "done",
          newWords: newWords !== null,
          keep: keep === "1",
        });
      },
      (error) => {
        running.current = false;
        // Another phone turned sync on with its budget: this one is no
        // longer the home (its upload mark is gone), its screen says so.
        if (error instanceof AnotherEnvelopeError) setExit({ to: "elsewhere" });
        else setFailed(true);
      },
    );
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: once, at open
  useEffect(run, []);

  const width = Math.floor(progress * 100);
  return (
    <Page
      title={C.switchLabel}
      footer={
        failed ? (
          <Button variant="primary" fullWidth label={C.turnOn} onPress={run} />
        ) : null
      }
    >
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={C.uploadName}
        accessibilityValue={{ min: 0, max: 100, now: width }}
        style={styles.progress}
      >
        <Text style={[textStyle("titleMedium"), { color: colors.onSurface }]}>
          {uploadProgress(progress)}
        </Text>
        <View
          style={[
            styles.track,
            { backgroundColor: colors.surfaceContainerHighest },
          ]}
        >
          <ProgressFill percent={width} color={colors.primary} />
        </View>
      </View>
      <Reveal open={failed} gap={space[4]}>
        <Para live>{C.failed}</Para>
      </Reveal>
    </Page>
  );
}

const styles = StyleSheet.create({
  progress: { gap: space[3] },
  track: { height: space[1], borderRadius: space[1], overflow: "hidden" },
});
