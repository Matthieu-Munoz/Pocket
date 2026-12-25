// /sync/elsewhere (sync.md § Another device, § The data home, § The old
// phone): in place of the app on a phone that isn't the Pocket's home while
// sync is off. Each variant opens with the pocket shape and its one icon.
// - `elsewhere` (no store here, `smartphone`): _Tes données sont sur un
//   autre appareil_, how to turn sync on, _Je n’ai plus ce téléphone_ (a
//   sheet: restore a backup, or RECOMMENCER: this phone the home of an empty
//   budget).
// - `stopped` (sync went off with another home, `cloud_off`): its unsent
//   changes listed, exported alone or deleted (SUPPRIMER), the plain export,
//   deleting this copy. It stays so once sync is back on: then _Ajouter cet
//   appareil_ deletes this copy (SUPPRIMER first when changes are unsent)
//   and the phone pairs.
// - `notHome` (this phone kept `local`, another is the home now,
//   `phonelink_erase`): writes stop here; the backup, the plain export,
//   _Garder les données de cet appareil_ (sync on from here), deleting this
//   copy.
// The mode is read again when the app comes back to the foreground: a
// variant that changed shows, and a phone the mode lets back in goes Home.
// The back button leaves the app: nothing behind this screen can be written.
//
// _Supprimer les données de cet appareil_ and _Les supprimer_ are error-
// colored text buttons (sync.md: the kit's `error` tone).
import { brandPocket, seenMeta } from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { router } from "expo-router";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { AppState, BackHandler, StyleSheet, Text, View } from "react-native";
import { CONFIRM_WORD } from "@/data/auth";
import { deviceToday } from "@/data/today";
import { Page, Para } from "@/keys/parts";
import { NeedWordsError } from "@/safety/backup-save";
import { TypedConfirmSheet } from "@/ui/account/AccountDialogs";
import {
  ACCOUNT_COPY,
  asideLost,
  unsentLost,
  wordsWaitLines,
} from "@/ui/account/copy";
import { textFamily, textStyle } from "@/ui/fonts";
import { Button } from "@/ui/system/Button";
import { ConfirmDialog } from "@/ui/system/ConfirmDialog";
import { Icon, type SymbolName } from "@/ui/system/Icon";
import { PocketShape } from "@/ui/system/PocketShape";
import { toneColors } from "@/ui/system/pocket-shape";
import { useSnackbar } from "@/ui/system/snackbar";
import { useTheme } from "@/ui/theme";
import {
  SYNC_MODE_COPY as C,
  dataHomeBody,
  deleteConfirmed,
  freshBody,
  keepBody,
  restartConfirmed,
  stillOff,
  stoppedBody,
  stoppedTitle,
  unsentCard,
  unsentCardHere,
  unsentDeleteTitle,
} from "./copy";
import { NoPhoneSheet } from "./dialogs";
import { elsewhereShows } from "./mode";
import {
  type Deletion,
  DeletionNeedsConfirmation,
  deleteThisPhoneData,
  deletionHere,
  discardUnsent,
  exportPlainNow,
  exportUnsentNow,
  type ModeRead,
  readMode,
  saveBackupNow,
  startFreshHere,
} from "./services";

type Asking = "fresh" | "unsent" | "delete" | "keep" | "noPhone" | null;

export function ElsewhereScreen() {
  const snackbar = useSnackbar();
  const [read, setRead] = useState<ModeRead | null>(null);
  const [asking, setAsking] = useState<Asking>(null);
  const [busy, setBusy] = useState(false);
  /** What the deletion's sheet counts. */
  const [toDelete, setToDelete] = useState<Deletion>({
    unsent: 0,
    aside: 0,
    words: false,
  });
  /** What it did count: nothing else goes. Null while it can't be counted. */
  const counted = useRef<Deletion | null>(null);
  /** The last deletion removed nothing: said in its sheet. */
  const [failed, setFailed] = useState(false);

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
  // Back to the foreground: the mode again (another device may have turned
  // sync on or off, kept its data, or started fresh meanwhile).
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void reload().then((r) => {
        if (r && !elsewhereShows(r.screen)) router.replace("/" as never);
      });
    });
    return () => sub.remove();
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
  // Sync off, and the phone that kept the budget removed: nothing names it.
  const homeLabel =
    home === null && read.me.pocket.syncMode === "local" ? null : label;

  const file = async (save: () => Promise<boolean> | null, ok: string) => {
    const saving = save();
    if (saving === null) {
      snackbar.show({ message: C.backupFailed });
      return;
    }
    try {
      if (await saving) snackbar.show({ message: ok });
    } catch (error) {
      snackbar.show({
        message:
          error instanceof NeedWordsError
            ? C.wordsFirst
            : ok === C.exportReady
              ? C.exportFailed
              : C.backupFailed,
      });
    }
  };
  const exportPlain = () => void file(exportPlainNow, C.exportReady);
  const exportUnsent = () => void file(exportUnsentNow, C.exportReady);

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
      snackbar.show({ message: stillOff(homeLabel) });
    } else router.replace("/" as never);
  };

  // No route of its own: the store gone, the keys' launch hook sends this
  // phone to the first run or pairing (a replace to Home here came after it
  // and left Home without a store; emulator, LO2).
  const count = (deletion: Deletion) => {
    counted.current = deletion;
    setToDelete(deletion);
  };
  /** Can't be counted: the sheet asks for the word all the same. */
  const countAgain = () => {
    counted.current = null;
    return deletionHere().then(count, () => {});
  };
  const removeCopy = async (confirm = "", shown?: Deletion) => {
    setAsking(null);
    setBusy(true);
    try {
      await deleteThisPhoneData(confirm, shown);
      return;
    } catch (error) {
      if (error instanceof DeletionNeedsConfirmation) {
        count(error.deletion);
        setFailed(false);
      } else {
        // Something may have gone or come: the sheet says what is here now.
        await countAgain();
        setFailed(true);
      }
      setAsking("delete");
    } finally {
      setBusy(false);
    }
  };
  const deleteDialog =
    asking === "delete" ? (
      <TypedConfirmSheet
        title={C.deleteDataTitle}
        body={deletionBody(
          toDelete,
          read.me.pocket.syncMode === "cloud",
          failed,
        )}
        links={
          toDelete.unsent > 0
            ? [{ label: C.exportChanges, onPress: exportUnsent }]
            : []
        }
        field={C.typeToConfirm}
        matches={deleteConfirmed}
        confirm={C.remove}
        onConfirm={() =>
          void removeCopy(CONFIRM_WORD, counted.current ?? undefined)
        }
        onClose={() => setAsking(null)}
      />
    ) : null;
  const deleteButton = (
    <DeleteDataButton
      busy={busy}
      onPress={() => {
        setFailed(false);
        void countAgain().then(() => setAsking("delete"));
      }}
    />
  );
  const exportButton = (
    <Button
      variant="tonal"
      label={C.exportData}
      icon="download"
      disabled={busy}
      onPress={exportPlain}
    />
  );

  if (read.screen === "stopped") {
    // Sync back on: this old copy never syncs again; deleting it is how
    // the phone pairs (unsent changes first exported or typed away).
    const backOn = read.me.pocket.syncMode === "cloud";
    return (
      <Page
        footer={
          backOn ? (
            <Button
              variant="primary"
              fullWidth
              label={C.addThisDevice}
              loading={busy}
              onPress={() => void removeCopy()}
            />
          ) : null
        }
      >
        <Illustrated icon="cloud_off" heading={stoppedTitle(label)} />
        <Para>
          {backOn ? `${C.backOn} ${C.stoppedBodyTail}` : stoppedBody(homeLabel)}
        </Para>
        {read.unsent > 0 ? (
          <Card icon="sync_problem">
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
                onPress={exportUnsent}
              />
              <DeleteChangesButton
                busy={busy}
                onPress={() => setAsking("unsent")}
              />
            </View>
          </Card>
        ) : null}
        <View style={styles.stack}>
          {exportButton}
          {backOn ? null : deleteButton}
        </View>
        {asking === "unsent" ? (
          <TypedConfirmSheet
            title={unsentDeleteTitle(read.unsent)}
            body={[C.unsentDeleteBody]}
            field={C.typeToConfirm}
            matches={deleteConfirmed}
            confirm={C.remove}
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
      <Page>
        <Illustrated icon="phonelink_erase" heading={C.notHomeTitle} />
        <Para>{C.notHomeBody}</Para>
        <View style={styles.stack}>
          <Button
            variant="primary"
            label={C.saveBackup}
            disabled={busy}
            onPress={() => void file(saveBackupNow, C.backupSaved)}
          />
          {exportButton}
          <Button
            variant="secondary"
            label={C.keepData}
            disabled={busy}
            onPress={() => setAsking("keep")}
          />
          {deleteButton}
        </View>
        {asking === "keep" ? (
          <ConfirmDialog
            title={C.keepTitle}
            body={keepBody(label)}
            confirm={C.keepConfirm}
            cancel={C.cancel}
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
      <Illustrated icon="smartphone" heading={C.dataHomeTitle} />
      <Para>{dataHomeBody(homeLabel, seen)}</Para>
      <Card icon="settings">
        <Para>
          {C.howToBefore}
          <Text style={styles.path}>{C.howToPath}</Text>
          {C.howToAfter}
        </Para>
      </Card>
      <View style={styles.start}>
        <Button
          variant="text"
          flush="start"
          label={C.noPhone}
          disabled={busy}
          onPress={() => setAsking("noPhone")}
        />
      </View>
      {asking === "noPhone" ? (
        <NoPhoneSheet
          label={label}
          onRestore={() => {
            setAsking(null);
            router.push("/restore" as never);
          }}
          onFresh={() => setAsking("fresh")}
          onClose={() => setAsking(null)}
        />
      ) : null}
      {asking === "fresh" ? (
        <TypedConfirmSheet
          title={C.freshTitle}
          body={[freshBody(label)]}
          field={C.freshField}
          matches={restartConfirmed}
          confirm={C.freshConfirm}
          onConfirm={() =>
            void act(startFreshHere, () => router.replace("/" as never))
          }
          onClose={() => setAsking(null)}
        />
      ) : null}
    </Page>
  );
}

/** What the deletion's sheet says: what would be lost for good, counted. */
export function deletionBody(
  { unsent, aside, words, waits }: Deletion,
  /** Sync is on: the rest of the budget comes back. */
  back: boolean,
  failed = false,
): string[] {
  return [
    ...(failed ? [ACCOUNT_COPY.deleteFailed] : []),
    C.deleteDataBody,
    ...(unsent > 0 ? [unsentLost(unsent, back)] : []),
    ...(aside > 0 ? [asideLost(aside)] : []),
    ...(words ? [ACCOUNT_COPY.wordsUnnoted] : []),
    ...wordsWaitLines(waits),
  ];
}

/** _Supprimer les données de cet appareil_: error-colored text (sync.md). */
export function DeleteDataButton(p: { busy: boolean; onPress: () => void }) {
  return (
    <Button
      variant="text"
      tone="error"
      label={C.deleteData}
      icon="delete"
      disabled={p.busy}
      onPress={p.onPress}
    />
  );
}

/** _Les supprimer_ (the unsent changes' card): error-colored text (sync.md). */
export function DeleteChangesButton(p: { busy: boolean; onPress: () => void }) {
  return (
    <Button
      variant="text"
      tone="error"
      label={C.deleteChanges}
      disabled={p.busy}
      onPress={p.onPress}
    />
  );
}

/** The pocket shape with the variant's one icon, then its title (the screen's heading). */
function Illustrated({ icon, heading }: { icon: SymbolName; heading: string }) {
  const theme = useTheme();
  const { colors } = theme;
  return (
    <View style={styles.illustrated}>
      <PocketShape
        tone="brand"
        {...brandPocket(size.pocketOutline)}
        style={styles.pocket}
      >
        <View style={styles.pocketIcon}>
          <Icon
            name={icon}
            size={size.emptyStateIcon}
            color={toneColors("brand", theme).content}
          />
        </View>
      </PocketShape>
      <Text
        accessibilityRole="header"
        style={[textStyle("headlineSmall"), { color: colors.onSurface }]}
      >
        {heading}
      </Text>
    </View>
  );
}

function Card({ icon, children }: { icon: SymbolName; children: ReactNode }) {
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
      <View style={styles.cardRow}>
        <Icon
          name={icon}
          color={
            icon === "sync_problem" ? colors.error : colors.onSurfaceVariant
          }
        />
        <View style={styles.cardText}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  illustrated: { gap: space[4], alignItems: "flex-start" },
  pocket: { width: size.pocketOutline, height: size.pocketOutline },
  // The symbol sits in the pocket's body, a little above its middle.
  pocketIcon: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: space[2],
  },
  card: {
    padding: space[4],
    borderWidth: size.hairline,
    borderRadius: corner.medium,
  },
  cardRow: { flexDirection: "row", gap: space[3] },
  cardText: { flex: 1, gap: space[3] },
  // The path: a place, not a link, weight 600 (sync.md).
  path: { fontFamily: textFamily(600) },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  stack: { gap: space[2], alignItems: "flex-start" },
  start: { alignItems: "flex-start" },
});
