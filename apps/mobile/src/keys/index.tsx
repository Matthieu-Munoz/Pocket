// What other screens render of the keys (local-first, lane keys-ux): Home's
// 12 words to note, the scanner's camera, and Réglages' _Synchronisation_
// (_Appareils_, _Mots de récupération_, _Changer mes mots de récupération_).
import {
  KEYS_COPY as C,
  NBSP,
  quarantineLine,
  syncStatusMeta,
} from "@pocket/shared";
import { CameraView } from "expo-camera";
import { router, useFocusEffect } from "expo-router";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { StyleSheet, View } from "react-native";
import { useRelaySync } from "@/data/local-store";
import { localController } from "@/data/local-store/device";
import { BackupRows } from "@/safety";
import { SyncSwitchRow } from "@/sync-mode/SyncSwitchRow";
import { useOnline } from "@/ui/plan/useOnline";
import {
  SettingsDivider,
  SettingsRow,
  SettingsSection,
} from "@/ui/settings/SettingsBlock";
import { RelaySyncSheet } from "@/ui/sync/RelaySyncSheet";
import { relaySheetOpens, relaySheetView } from "@/ui/sync/relay-status";
import { RowMotion } from "@/ui/system/RowMotion";
import { useSnackbar } from "@/ui/system/snackbar";
import { ChangeWordsDialog } from "./dialogs";
import { keysErrorNote } from "./error-note";
import { useKeptPhrase } from "./kept-phrase";
import {
  behind,
  changePhoneWords,
  keysApi,
  resumePhoneWords,
  takeWordsNotice,
} from "./services";
import { SYNC_PAUSED, syncNotice, WORDS_TO_CHECK } from "./sync-notice";
import { WordsChangedElsewhereError } from "./words-change";
import { wordsToNote } from "./words-to-note";

export { useKeysRedirect } from "./launch-hook";

/** Whether the 12 words wait to be noted: Home's first slip. */
export function useWordsToNote(): boolean {
  const kept = useKeptPhrase();
  const { state } = useRelaySync();
  return wordsToNote({ kept, syncState: state });
}

/** The camera view that reads a pairing QR code (the permission is the caller's). */
export function PairingScanner({
  onCode,
}: {
  onCode: (code: string) => void;
}): ReactNode {
  return (
    <CameraView
      style={StyleSheet.absoluteFill}
      facing="back"
      barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
      onBarcodeScanned={({ data }) => onCode(data)}
    />
  );
}

/** Réglages › Appareils: the count, then the screen. */
export function DevicesSection(): ReactNode {
  const [count, setCount] = useState<number | null>(null);
  // Again each time Réglages shows: a device may have come or gone (B1).
  useFocusEffect(
    useCallback(() => {
      keysApi.me().then(
        (me) => setCount(me.devices.filter((d) => d.revokedAt === null).length),
        () => {},
      );
    }, []),
  );
  // Its line is kept until the count is known, which offline it never is:
  // nothing under the row moves, and the row opens the screen all the same.
  return (
    <SettingsRow
      label={C.devicesTitle}
      value={count === null ? NBSP : String(count)}
      spoken={count === null ? C.devicesTitle : undefined}
      onPress={() => router.push("/devices")}
    />
  );
}

/** What a refused or failed change of the words says (a snackbar). */
function changeWordsNote(error: unknown): string {
  if (error instanceof WordsChangedElsewhereError) return error.message;
  return keysErrorNote(error);
}

/**
 * _Changer mes mots de récupération_: its dialog, then the new words
 * on their screen once their envelope is on the relay. A change left pending goes up again when Réglages shows;
 * a refusal found then is said once.
 */
function useChangeWords() {
  const snackbar = useSnackbar();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  useFocusEffect(
    useCallback(() => {
      resumePhoneWords().then(() => {
        if (takeWordsNotice()) {
          snackbar.show({ message: new WordsChangedElsewhereError().message });
        }
      });
    }, [snackbar]),
  );
  const change = () => {
    setAsking(false);
    if (busy) return;
    // The words kept first, then their envelope (`words-change.ts`).
    setBusy(true);
    changePhoneWords()
      .then(
        () => router.push("/phrase"),
        (error: unknown) => snackbar.show({ message: changeWordsNote(error) }),
      )
      .finally(() => setBusy(false));
  };
  return {
    asking,
    busy,
    ask: () => setAsking(true),
    change,
    close: () => setAsking(false),
  };
}

/** Unsent changes of a copy this phone's key doesn't open: kept aside, told with the store's own. */
function useKeptUnread(): number {
  const [count, setCount] = useState(0);
  useFocusEffect(
    useCallback(() => {
      localController()
        .keptUnread()
        .then(setCount, () => {});
    }, []),
  );
  return count;
}

/**
 * Réglages › Synchronisation, sync on (sync.md § The section in Réglages):
 * the state, _Appareils_, then _Mots de récupération_ when the words are
 * kept here, then _Changer mes mots de récupération_. The switch itself is
 * local-only's; sync off, the section is the backup tools (device-safety's):
 * nothing here then.
 */
export function SyncSection(): ReactNode {
  const kept = useKeptPhrase();
  const status = useRelaySync();
  const words = useChangeWords();
  const online = useOnline();
  const unsent = relaySheetView(status);
  const [open, setOpen] = useState(false);
  // All sent while it is open: it closes, and stays closed at the next one.
  const said = unsent.lines.length > 0;
  useEffect(() => {
    if (!said) setOpen(false);
  }, [said]);
  const left = useKeptUnread() + status.quarantine;
  const aside = left > 0 ? quarantineLine(left) : null;
  const paused = useSyncExternalStore(behind.subscribe, behind.get);
  const notice = syncNotice({ paused, relayDate: status.relayDate ?? null });
  // This phone is the data home (sync off): the switch, off, and the
  // backup file (device-safety's row); no devices, no words to show.
  if (status.state === "local") {
    return (
      <SettingsSection title={C.syncTitle}>
        <SyncSwitchRow on={false} meta="" note={aside} />
        <BackupRows />
      </SettingsSection>
    );
  }
  return (
    <>
      <SettingsSection title={C.syncTitle}>
        <SyncSwitchRow
          on
          meta={
            paused ? SYNC_PAUSED : syncStatusMeta(status.state, status.outbox)
          }
          note={aside}
          notice={notice}
        />
        {/* What waits, and _Réessayer_ (SY-06): there only then. */}
        {relaySheetOpens(status) ? (
          <SettingsRow
            key="unsent"
            label={unsent.title}
            value={unsent.lines[0]?.text}
            onPress={() => setOpen(true)}
          />
        ) : null}
        <DevicesSection />
        {/* One child of the block: the row's line comes and goes with it. */}
        <View>
          <RowMotion scope={kept === undefined ? "reading" : "read"}>
            {kept ? (
              <View key="words">
                <SettingsRow
                  label={C.wordsRow}
                  value={
                    kept.doubted
                      ? WORDS_TO_CHECK
                      : kept.noted
                        ? C.wordsNoted
                        : C.wordsNotNoted
                  }
                  onPress={() => router.push("/phrase")}
                />
                <SettingsDivider />
              </View>
            ) : null}
          </RowMotion>
          <SettingsRow
            label={C.changeWords}
            busy={words.busy}
            disabled={!online}
            disabledNote={C.online}
            onPress={words.ask}
          />
        </View>
      </SettingsSection>
      {words.asking ? (
        <ChangeWordsDialog onChange={words.change} onClose={words.close} />
      ) : null}
      {open && said ? (
        <RelaySyncSheet status={status} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
