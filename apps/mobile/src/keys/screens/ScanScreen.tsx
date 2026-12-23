// _Ajouter un appareil_ (pairing.md § Android layout: the approving phone):
// the camera reads the other device's code; _Ajouter « Firefox sur Mac » à
// ton Pocket ?_ hands it the key, sealed with the code's secret.
import { KEYS_COPY as C, deviceAdded, isPocketCode } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { useRef, useState, useSyncExternalStore } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { Button } from "@/ui/system/Button";
import { CrossFade } from "@/ui/system/CrossFade";
import { useSnackbar } from "@/ui/system/snackbar";
import { createApproval } from "../approval";
import { ApproveDialog } from "../dialogs";
import { Note, PAGE_GAP, Page, Para } from "../parts";
import { approvalFacts, approveCode } from "../services";

/** The camera reads the same code many times a second: once said, not again for this long. */
const SAME_CODE_MS = 3_000;

export function ScanScreen() {
  const [permission, ask] = useCameraPermissions();
  const [note, setNote] = useState<string | null>(null);
  const said = useRef<{ text: string; at: number } | null>(null);
  const snackbar = useSnackbar();
  const [approval] = useState(() =>
    createApproval({
      facts: approvalFacts,
      approve: approveCode,
      onNote: setNote,
      onAdded: (label) => {
        if (label) snackbar.show({ message: deviceAdded(label) });
        router.back();
      },
    }),
  );
  const asking = useSyncExternalStore(
    approval.subscribe,
    approval.asking,
    approval.asking,
  );

  const onCode = (text: string) => {
    if (approval.busy()) return;
    const last = said.current;
    if (last?.text === text && Date.now() - last.at < SAME_CODE_MS) return;
    said.current = { text, at: Date.now() };
    if (!isPocketCode(text)) {
      setNote(C.notPocketCode);
      return;
    }
    setNote(null);
    void approval.open(text);
  };

  const camera = permission?.granted
    ? "granted"
    : permission && !permission.canAskAgain
      ? "denied"
      : "ask";
  return (
    <Page title={C.addDevice} onBack={() => router.back()}>
      {/* Not read yet, the permission is no answer: what it says is there. */}
      <CrossFade value={camera} scope={permission ? "read" : "reading"} quiet>
        <View style={styles.state}>
          {camera === "granted" ? (
            <>
              <Para>{C.scannerTitle}</Para>
              <View style={styles.camera}>
                <CameraView
                  style={StyleSheet.absoluteFill}
                  facing="back"
                  barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                  onBarcodeScanned={({ data }) => onCode(data)}
                />
              </View>
            </>
          ) : camera === "denied" ? (
            <>
              <Para>{C.cameraDenied}</Para>
              <Button
                variant="tonal"
                label={C.openSettings}
                onPress={() => void Linking.openSettings()}
              />
            </>
          ) : (
            <>
              <Para>{C.cameraWhy}</Para>
              <Button
                variant="primary"
                label={C.allow}
                onPress={() => void ask()}
              />
            </>
          )}
        </View>
      </CrossFade>
      <Note text={note} />
      {asking ? (
        <ApproveDialog
          label={asking.label}
          onApprove={() => void approval.approve()}
          onClose={approval.close}
        />
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  state: { gap: PAGE_GAP },
  camera: {
    aspectRatio: 1,
    width: "100%",
    borderRadius: space[4],
    overflow: "hidden",
  },
});
