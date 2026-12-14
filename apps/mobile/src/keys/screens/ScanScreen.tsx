// _Ajouter un appareil_ (pairing.md § Android layout: the approving phone):
// the camera reads the other device's code; _Ajouter « Firefox sur Mac » à
// ton Pocket ?_ hands it the key, sealed with the code's secret.
import {
  KEYS_COPY as C,
  deviceAdded,
  isPocketCode,
  labelForCode,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { Button } from "@/ui/system/Button";
import { useSnackbar } from "@/ui/system/snackbar";
import { ApproveDialog } from "../dialogs";
import { Page, Para } from "../parts";
import { approveCode, keysApi } from "../services";

export function ScanScreen() {
  const [permission, ask] = useCameraPermissions();
  const scanned = useRef(false);
  const [note, setNote] = useState<string | null>(null);
  const [asking, setAsking] = useState<{
    qr: string;
    label: string | null;
  } | null>(null);
  const snackbar = useSnackbar();

  const onCode = (text: string) => {
    if (scanned.current) return;
    if (!isPocketCode(text)) {
      setNote(C.notPocketCode);
      return;
    }
    scanned.current = true;
    keysApi.me().then(
      (me) =>
        setAsking({
          qr: text,
          label: labelForCode(text, me.devices, me.deviceId),
        }),
      () => {
        scanned.current = false;
        setNote(C.online);
      },
    );
  };

  const approve = (qr: string, label: string | null) => {
    setAsking(null);
    approveCode(qr).then(
      () => {
        if (label) snackbar.show({ message: deviceAdded(label) });
        router.back();
      },
      () => {
        scanned.current = false;
        setNote(C.pairingFailed);
      },
    );
  };

  return (
    <Page title={C.addDevice} onBack={() => router.back()}>
      {permission?.granted ? (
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
      ) : permission && !permission.canAskAgain ? (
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
      {note ? <Para live>{note}</Para> : null}
      {asking ? (
        <ApproveDialog
          label={asking.label}
          onApprove={() => approve(asking.qr, asking.label)}
          onClose={() => {
            setAsking(null);
            scanned.current = false;
          }}
        />
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  camera: {
    aspectRatio: 1,
    width: "100%",
    borderRadius: space[4],
    overflow: "hidden",
  },
});
