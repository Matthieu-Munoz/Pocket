// Appareils (devices.md § Android layout): this phone first, then the others
// by last seen; a tap opens the row's sheet (_Renommer_, _Retirer cet
// appareil_); _Ajouter un appareil_ opens the scanner. _Il a été perdu ou
// volé_ changes the key, with its progress above the list; it resumes when
// the screen opens again.

import {
  KEYS_COPY as C,
  type DeviceRow,
  deviceRevoked,
  deviceRows,
  type IsoDate,
  type MeResponse,
  rotationProgress,
  tellApart,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { syncLocalNow } from "@/data/local-store";
import { localController } from "@/data/local-store/device";
import { deviceToday } from "@/data/today";
import { textStyle } from "@/ui/fonts";
import { SettingsRow, SettingsSection } from "@/ui/settings/SettingsBlock";
import { Button } from "@/ui/system/Button";
import { InfoSheet } from "@/ui/system/InfoSheet";
import { ProgressFill } from "@/ui/system/ProgressFill";
import { useSnackbar } from "@/ui/system/snackbar";
import { useTheme } from "@/ui/theme";
import { RenameDialog, RevokeDialog } from "../dialogs";
import { Page, Para } from "../parts";
import { RotationRefusedError } from "../rotation-refused";
import { keysApi, rotateFromPhone, rotations } from "../services";

type Open =
  | { kind: "sheet"; row: DeviceRow }
  | { kind: "rename"; row: DeviceRow }
  | { kind: "revoke"; row: DeviceRow }
  | null;

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

export function DevicesScreen() {
  const snackbar = useSnackbar();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(() => {
    keysApi.me().then(setMe, () => setNote(C.online));
  }, []);
  useEffect(load, [load]);

  const rotate = useCallback(
    (label: string | null) => {
      setProgress(0);
      rotateFromPhone((f) => setProgress(f)).then(
        ({ newWords }) => {
          setProgress(null);
          if (label) snackbar.show({ message: deviceRevoked(label, true) });
          load();
          if (newWords) router.push("/phrase");
        },
        (error: unknown) => {
          setProgress(null);
          // Another device holds the Pocket's new key: this phone pairs.
          if (error instanceof RotationRefusedError) {
            router.replace("/pair");
            return;
          }
          setNote(C.online);
        },
      );
    },
    [load, snackbar],
  );

  // A rotation left halfway (the app was closed): it goes on.
  useEffect(() => {
    rotations.read().then(
      (saved) => {
        if (saved) rotate(null);
      },
      () => {},
    );
  }, [rotate]);

  const rows = me
    ? tellApart(
        deviceRows(me.devices, me.deviceId, deviceToday() as IsoDate),
        me.devices,
      )
    : [];

  const revoke = async (row: DeviceRow, lost: boolean) => {
    setOpen(null);
    try {
      if (lost) {
        // Caught up first: the store is emptied when the new key comes.
        await syncLocalNow();
        if ((await localController().unsentCount()) > 0) {
          setNote(C.online);
          return;
        }
      }
      await keysApi.devicesRevoke({ params: { id: row.id } });
      setMe((m) =>
        m ? { ...m, devices: m.devices.filter((d) => d.id !== row.id) } : m,
      );
      if (lost) rotate(row.label);
      else snackbar.show({ message: deviceRevoked(row.label, false) });
    } catch {
      setNote(C.online);
    }
  };

  const rename = (row: DeviceRow, label: string) => {
    setOpen(null);
    keysApi
      .devicesUpdate({ params: { id: row.id }, body: { label } })
      .then(load, () => setNote(C.online));
  };

  return (
    <Page title={C.devicesTitle} onBack={goBack}>
      {progress !== null ? <RotationProgress fraction={progress} /> : null}
      {/* The section is the block: no second one inside (AM3), 16 dp from
          the edges as in Réglages (the page pads its content). */}
      <View testID="devices" style={styles.list}>
        <SettingsSection>
          {rows.map((row) => (
            <SettingsRow
              key={row.id}
              icon={row.icon}
              label={row.label}
              value={row.meta}
              spoken={row.spoken}
              onPress={() => setOpen({ kind: "sheet", row })}
            />
          ))}
          <SettingsRow
            icon="add"
            label={C.addDevice}
            disabled={progress !== null}
            onPress={() => router.push("/pair/scan")}
          />
        </SettingsSection>
      </View>
      {note ? <Para live>{note}</Para> : null}
      {open?.kind === "sheet" ? (
        <RowSheet
          row={open.row}
          onRename={() => setOpen({ kind: "rename", row: open.row })}
          onRevoke={() => setOpen({ kind: "revoke", row: open.row })}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open?.kind === "rename" ? (
        <RenameDialog
          label={open.row.label}
          onSave={(label) => rename(open.row, label)}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open?.kind === "revoke" ? (
        <RevokeDialog
          label={open.row.label}
          onRevoke={(lost) => void revoke(open.row, lost)}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </Page>
  );
}

function RotationProgress({ fraction }: { fraction: number }) {
  const { colors } = useTheme();
  const percent = Math.round(fraction * 100);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={rotationProgress(percent)}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={styles.progress}
    >
      <Text style={[textStyle("bodyMedium"), { color: colors.onSurface }]}>
        {rotationProgress(percent)}
      </Text>
      <View
        style={[styles.track, { backgroundColor: colors.secondaryContainer }]}
      >
        <ProgressFill percent={percent} color={colors.primary} />
      </View>
    </View>
  );
}

/** The row's sheet: _Renommer_, and on another device _Retirer cet appareil_. */
function RowSheet({
  row,
  onRename,
  onRevoke,
  onClose,
}: {
  row: DeviceRow;
  onRename: () => void;
  onRevoke: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  return (
    <InfoSheet title={row.label} onClose={onClose}>
      {() => (
        <View style={styles.sheet}>
          <Text
            style={[
              textStyle("bodyMedium"),
              { color: colors.onSurfaceVariant },
            ]}
          >
            {row.meta}
          </Text>
          <Button
            variant="text"
            flush="start"
            icon="edit"
            label={C.rename}
            onPress={onRename}
          />
          {row.isThis ? null : (
            <Button
              variant="text"
              flush="start"
              icon="delete"
              label={C.revoke}
              onPress={onRevoke}
            />
          )}
        </View>
      )}
    </InfoSheet>
  );
}

const styles = StyleSheet.create({
  list: { marginHorizontal: -space[4] },
  progress: { gap: space[2] },
  track: { height: space[1], borderRadius: space[1], overflow: "hidden" },
  // Its words and its buttons on the title's edge.
  sheet: { paddingHorizontal: space[6], gap: space[2] },
});
