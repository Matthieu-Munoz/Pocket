// /sync/elsewhere (sync.md § Another device, § The data home, § The old
// phone): in place of the app on a phone that isn't the Pocket's home while
// sync is off.
// - `elsewhere` (no store here): _Tes données sont sur un autre appareil_,
//   how to turn sync on, _Je n’ai plus ce téléphone_ (restore a backup, or
//   RECOMMENCER: this phone the home of an empty budget).
// - `stopped` (sync went off on another phone): its unsent changes listed,
//   exported or deleted (SUPPRIMER), the plain export, deleting this copy.
//   It stays so once sync is back on: deleting this copy is the way to pair.
// - `notHome` (this phone kept `local`, another is the home now): writes
//   stop here; the backup, the plain export, _Garder les données de cet
//   appareil_ (sync on from here), deleting this copy.
// The back button leaves the app: nothing behind this screen can be written.
import { seenMeta } from "@pocket/shared";
import { corner, space } from "@pocket/tokens";
import { router } from "expo-router";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { BackHandler, StyleSheet, View } from "react-native";
import { deviceToday } from "@/data/today";
import { Page, Para } from "@/keys/parts";
import { Button } from "@/ui/system/Button";
import { useSnackbar } from "@/ui/system/snackbar";
import { useTheme } from "@/ui/theme";
import {
  SYNC_MODE_COPY as C,
  dataHomeBody,
  deleteConfirmed,
  freshBody,
  freshHelp,
  keepBody,
  restartConfirmed,
  stillOff,
  stoppedBody,
  stoppedTitle,
  unsentCard,
  unsentCardHere,
  unsentDeleteTitle,
} from "./copy";
import { ConfirmDialog, TypedConfirmDialog } from "./dialogs";
import {
  deleteThisPhoneData,
  discardUnsent,
  exportPlainNow,
  type ModeRead,
  readMode,
  saveBackupNow,
  startFreshHere,
} from "./services";

type Asking = "fresh" | "unsent" | "delete" | "keep" | null;

export function ElsewhereScreen() {
  const snackbar = useSnackbar();
  const [read, setRead] = useState<ModeRead | null>(null);
  const [asking, setAsking] = useState<Asking>(null);
  const [noPhone, setNoPhone] = useState(false);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(
    () =>
      readMode().then(
        (r) => {
          setRead(r);
          return r;
        },
        () => null,
      ),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      BackHandler.exitApp();
      return true;
    });
    return () => sub.remove();
  }, []);

  if (!read) return <Page>{null}</Page>;
  const home = read.me.pocket.homeDevice;
  const label = read.label;

  const file = async (save: () => Promise<boolean> | null, ok: string) => {
    const saving = save();
    if (saving === null) {
      snackbar.show({ message: C.backupFailed });
      return;
    }
    try {
      if (await saving) snackbar.show({ message: ok });
    } catch {
      snackbar.show({
        message: ok === C.exportReady ? C.exportFailed : C.backupFailed,
      });
    }
  };
  const exportPlain = () => void file(exportPlainNow, C.exportReady);

  const act = async (work: () => Promise<unknown>, then: () => void) => {
    setAsking(null);
    setBusy(true);
    try {
      await work();
      then();
    } catch {
      snackbar.show({ message: C.failed });
    } finally {
      setBusy(false);
    }
  };

  const recheck = async () => {
    setBusy(true);
    const r = await reload();
    setBusy(false);
    if (!r) return;
    if (r.screen === "elsewhere" || r.screen === "stopped") {
      snackbar.show({ message: stillOff(label) });
    } else router.replace("/" as never);
  };

  const deleteDialog =
    asking === "delete" ? (
      <TypedConfirmDialog
        title={C.deleteDataTitle}
        body={C.deleteDataBody}
        field={C.typeToConfirm}
        confirm={C.remove}
        typed={deleteConfirmed}
        // No route of its own: the store gone, the keys' launch hook sends
        // this phone to the first run or pairing (a replace to Home here
        // came after it and left Home without a store; emulator, LO2).
        onConfirm={() => void act(deleteThisPhoneData, () => {})}
        onClose={() => setAsking(null)}
      />
    ) : null;
  const deleteButton = (
    <Button
      variant="text"
      label={C.deleteData}
      icon="delete"
      disabled={busy}
      onPress={() => setAsking("delete")}
    />
  );

  if (read.screen === "stopped") {
    return (
      <Page heading={stoppedTitle(label)}>
        <Para>{stoppedBody(label)}</Para>
        {read.unsent > 0 ? (
          <Card>
            <Para>
              {read.stoppedFrom === "here"
                ? unsentCardHere(read.unsent, label)
                : unsentCard(read.unsent, label)}
            </Para>
            <View style={styles.actions}>
              <Button
                variant="tonal"
                label={C.exportChanges}
                icon="download"
                disabled={busy}
                onPress={exportPlain}
              />
              <Button
                variant="text"
                label={C.deleteChanges}
                disabled={busy}
                onPress={() => setAsking("unsent")}
              />
            </View>
          </Card>
        ) : null}
        <Button
          variant="secondary"
          label={C.exportData}
          icon="download"
          disabled={busy}
          onPress={exportPlain}
        />
        {deleteButton}
        {asking === "unsent" ? (
          <TypedConfirmDialog
            title={unsentDeleteTitle(read.unsent)}
            body={C.unsentDeleteBody}
            field={C.typeToConfirm}
            confirm={C.remove}
            typed={deleteConfirmed}
            onConfirm={() => void act(discardUnsent, () => void reload())}
            onClose={() => setAsking(null)}
          />
        ) : null}
        {deleteDialog}
      </Page>
    );
  }

  if (read.screen === "notHome") {
    return (
      <Page heading={C.notHomeTitle}>
        <Para>{C.notHomeBody}</Para>
        <Button
          variant="secondary"
          label={C.saveBackup}
          disabled={busy}
          onPress={() => void file(saveBackupNow, C.backupSaved)}
        />
        <Button
          variant="secondary"
          label={C.exportData}
          icon="download"
          disabled={busy}
          onPress={exportPlain}
        />
        <Button
          variant="tonal"
          label={C.keepData}
          disabled={busy}
          onPress={() => setAsking("keep")}
        />
        {deleteButton}
        {asking === "keep" ? (
          <ConfirmDialog
            title={C.keepTitle}
            body={keepBody(label)}
            confirm={C.keepConfirm}
            destructive
            onConfirm={() => {
              setAsking(null);
              router.replace("/sync/upload?keep=1" as never);
            }}
            onClose={() => setAsking(null)}
          />
        ) : null}
        {deleteDialog}
      </Page>
    );
  }

  // elsewhere: this phone holds no copy.
  const seen = home ? seenMeta(home.lastSeenAt, deviceToday()).spoken : "";
  return (
    <Page
      heading={C.dataHomeTitle}
      footer={
        <Button
          variant="primary"
          fullWidth
          label={C.checkAgain}
          loading={busy}
          onPress={() => void recheck()}
        />
      }
    >
      <Para>{dataHomeBody(label, seen)}</Para>
      <Card>
        <Para>
          {C.howToBefore}
          {C.howToPath}
          {C.howToAfter}
        </Para>
      </Card>
      {noPhone ? (
        <View style={styles.choices}>
          <Button
            variant="secondary"
            label={C.restore}
            disabled={busy}
            onPress={() => router.push("/restore" as never)}
          />
          <Para small>{C.restoreHelp}</Para>
          <Button
            variant="text"
            label={C.fresh}
            disabled={busy}
            onPress={() => setAsking("fresh")}
          />
          <Para small>{freshHelp(label)}</Para>
        </View>
      ) : (
        <Button
          variant="text"
          label={C.noPhone}
          disabled={busy}
          onPress={() => setNoPhone(true)}
        />
      )}
      {asking === "fresh" ? (
        <TypedConfirmDialog
          title={C.freshTitle}
          body={freshBody(label)}
          field={C.freshField}
          confirm={C.freshConfirm}
          typed={restartConfirmed}
          onConfirm={() =>
            void act(startFreshHere, () => router.replace("/" as never))
          }
          onClose={() => setAsking(null)}
        />
      ) : null}
    </Page>
  );
}

function Card({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          borderColor: colors.outlineVariant,
          backgroundColor: colors.surfaceContainerLow,
        },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space[3],
    padding: space[4],
    borderWidth: 1,
    borderRadius: corner.medium,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  choices: { gap: space[2] },
});
