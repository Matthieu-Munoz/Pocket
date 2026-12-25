// Appareils (devices.md § Android layout): this phone first, then the others
// by last seen; a tap opens the row's sheet (_Renommer_, _Retirer cet
// appareil_); _Ajouter un appareil_ opens the scanner. _Il a été perdu ou
// volé_ changes the key, with its progress above the list; it resumes when
// the screen opens again.

import {
  ApiError,
  KEYS_COPY as C,
  type DeviceRow,
  deviceRevoked,
  deviceRows,
  type IsoDate,
  type MeResponse,
  meResponseSchema,
  rotationProgress,
  tellApart,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { syncLocalNow } from "@/data/local-store";
import { localController } from "@/data/local-store/device";
import { deviceToday } from "@/data/today";
import { textStyle } from "@/ui/fonts";
import { noteOwnChange } from "@/ui/own-change";
import { SettingsRow, SettingsSection } from "@/ui/settings/SettingsBlock";
import { Button } from "@/ui/system/Button";
import { haptic } from "@/ui/system/haptics";
import { InfoSheet } from "@/ui/system/InfoSheet";
import { ProgressFill } from "@/ui/system/ProgressFill";
import { Reveal } from "@/ui/system/Reveal";
import { RowMotion } from "@/ui/system/RowMotion";
import { useSnackbar } from "@/ui/system/snackbar";
import { useTheme } from "@/ui/theme";
import { RenameDialog, RevokeDialog } from "../dialogs";
import { keyChangeNote } from "../error-note";
import { Note, PAGE_GAP, Page } from "../parts";
import { RowDivider } from "../RowDivider";
import { RotationRefusedError } from "../rotation-refused";
import { WordsToNoteError } from "../rotation-words";
import {
  changeWaitsForWords,
  ensureClaimed,
  keysApi,
  phoneKeyIsStale,
  rotateFromPhone,
  settleRotation,
} from "../services";

type Open =
  | { kind: "sheet"; row: DeviceRow }
  | { kind: "rename"; row: DeviceRow }
  | { kind: "revoke"; row: DeviceRow }
  | null;

/** What the list shows of `GET me`, kept on this phone for offline (SY-27). */
const listSchema = meResponseSchema.pick({ deviceId: true, devices: true });
type DeviceList = Pick<MeResponse, "deviceId" | "devices">;
/** `pocketPref`: goes with the budget when it is wiped. */
const LIST_PREF = "devicesMe";

async function keptList(): Promise<DeviceList | null> {
  try {
    const kept = await localController().pocketPref(LIST_PREF);
    return kept ? listSchema.parse(JSON.parse(kept)) : null;
  } catch {
    return null;
  }
}

function keepList({ deviceId, devices }: DeviceList): void {
  localController()
    .setPocketPref(LIST_PREF, JSON.stringify({ deviceId, devices }))
    .catch(() => {});
}

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

export function DevicesScreen() {
  const snackbar = useSnackbar();
  const [me, setMe] = useState<DeviceList | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(() => {
    keysApi.me().then(
      (now) => {
        setMe(now);
        setNote(null);
        keepList(now);
      },
      async () => {
        setNote(C.online);
        const kept = await keptList();
        // Never over an answer of this visit.
        setMe((shown) => shown ?? kept);
      },
    );
  }, []);
  // Each time the screen shows: back from the scanner, the device just
  // added is in the list (B1).
  useFocusEffect(load);

  const rotate = useCallback(
    (label: string | null) => {
      setProgress(0);
      rotateFromPhone((f) => setProgress(f)).then(
        ({ newWords }) => {
          setProgress(null);
          if (label) {
            haptic("confirm");
            snackbar.show({ message: deviceRevoked(label, true) });
          }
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
          // The device has gone; the key changes once the new words are noted.
          if (error instanceof WordsToNoteError) {
            if (label) {
              haptic("confirm");
              snackbar.show({ message: deviceRevoked(label, false) });
            }
            router.push("/phrase?after=back");
            return;
          }
          // The device has gone; this Pocket takes no other key yet.
          if (
            label &&
            !(error instanceof ApiError && error.code === "key_unconfirmed")
          )
            haptic("reject");
          else if (label) {
            haptic("confirm");
            snackbar.show({ message: deviceRevoked(label, false) });
          }
          settleRotation().then(
            (saved) => setNote(keyChangeNote(error, saved !== null)),
            () => setNote(keyChangeNote(error, true)),
          );
        },
      );
    },
    [load, snackbar],
  );

  // A rotation left halfway (the app was closed), or whose new words have
  // just been noted: it goes on. While they aren't, it waits.
  useFocusEffect(
    useCallback(() => {
      settleRotation().then(
        async (saved) => {
          if (saved && !(await changeWaitsForWords())) rotate(null);
        },
        () => {},
      );
    }, [rotate]),
  );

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
        // Only the Pocket's own key can be changed: without it, this phone
        // couldn't read what it would seal again. The lost device leaves
        // all the same.
        const claim = await ensureClaimed({ again: true });
        if (claim === "other" || claim === "none") {
          await keysApi.devicesRevoke({ params: { id: row.id } });
          haptic("confirm");
          snackbar.show({ message: deviceRevoked(row.label, false) });
          // The server behind this phone: nothing to pair with.
          if (claim === "none" || (await phoneKeyIsStale()))
            router.replace("/pair");
          else load();
          return;
        }
        // Caught up first: everything goes under the new key.
        await syncLocalNow();
        if (localController().getSyncStatus().outbox > 0) {
          haptic("reject");
          setNote(C.online);
          return;
        }
      }
      await keysApi.devicesRevoke({ params: { id: row.id } });
      setNote(null);
      if (me) {
        const left = {
          ...me,
          devices: me.devices.filter((d) => d.id !== row.id),
        };
        noteOwnChange();
        setMe(left);
        keepList(left);
      }
      // Lost: done once its key is changed.
      if (lost) rotate(row.label);
      else {
        haptic("confirm");
        snackbar.show({ message: deviceRevoked(row.label, false) });
      }
    } catch {
      haptic("reject");
      setNote(C.online);
    }
  };

  // Refused or offline: the dialog keeps the name and says why.
  const rename = async (row: DeviceRow, label: string) => {
    await keysApi.devicesUpdate({ params: { id: row.id }, body: { label } });
    setOpen(null);
    load();
  };

  return (
    <Page title={C.devicesTitle} onBack={goBack}>
      <Reveal open={progress !== null} gap={PAGE_GAP}>
        <RotationProgress fraction={progress ?? 1} />
      </Reveal>
      {/* The section is the block: no second one inside (AM3), 16 dp from
          the edges as in Réglages (the page pads its content). */}
      <View testID="devices" style={styles.list}>
        <SettingsSection>
          {/* One child of the block: a device's line leaves with its row. */}
          <View>
            <RowMotion scope={me ? "devices" : "reading"}>
              {rows.map((row) => (
                <View key={row.id}>
                  <SettingsRow
                    icon={row.icon}
                    label={row.label}
                    value={row.meta}
                    spoken={row.spoken}
                    onPress={() => setOpen({ kind: "sheet", row })}
                  />
                  <RowDivider />
                </View>
              ))}
            </RowMotion>
            <SettingsRow
              icon="add"
              label={C.addDevice}
              disabled={progress !== null}
              onPress={() => router.push("/pair/scan")}
            />
          </View>
        </SettingsSection>
      </View>
      <Note text={note} />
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
