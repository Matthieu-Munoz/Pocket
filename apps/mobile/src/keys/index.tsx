// What other screens render of the keys (local-first, lane keys-ux): Home's
// phrase banner, the scanner's camera, and Réglages' _Synchronisation_
// (_Appareils_, _Mots de récupération_, _Changer mes mots de récupération_).
import {
  ApiError,
  KEYS_COPY as C,
  quarantineLine,
  syncStatusMeta,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { CameraView } from "expo-camera";
import { router, useFocusEffect } from "expo-router";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import { useRelaySync } from "@/data/local-store";
import { BackupRows } from "@/safety";
import { SyncSwitchRow } from "@/sync-mode/SyncSwitchRow";
import { textStyle } from "@/ui/fonts";
import { SettingsRow, SettingsSection } from "@/ui/settings/SettingsBlock";
import { Button } from "@/ui/system/Button";
import { Icon } from "@/ui/system/Icon";
import { useSnackbar } from "@/ui/system/snackbar";
import { useTheme } from "@/ui/theme";
import { ChangeWordsDialog } from "./dialogs";
import { phraseBannerShows } from "./phrase-banner";
import {
  changePhoneWords,
  currentKey,
  keysApi,
  phraseVault,
  resumePhoneWords,
  takeWordsNotice,
} from "./services";
import { WordsChangedElsewhereError } from "./words-change";

export { useKeysRedirect } from "./launch-hook";

/**
 * The 12 words kept on this phone and whether they were checked; null when
 * none, undefined while read. Read again each time the screen comes back,
 * when Pocket comes back in front and after each sync (ledger Y5: words
 * changed on another device are forgotten here, and the old ones must stop
 * showing _Vérifiés_ without leaving the screen).
 */
function useKeptPhrase(): { noted: boolean } | null | undefined {
  const [kept, setKept] = useState<{ noted: boolean } | null | undefined>(
    undefined,
  );
  const { lastSyncedAt } = useRelaySync();
  const [front, setFront] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setFront((n) => n + 1);
    });
    return () => sub.remove();
  }, []);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      // Read again on these: the effect's inputs, not used otherwise.
      void front;
      void lastSyncedAt;
      currentKey()
        .then((key) => (key ? phraseVault.read(key.pocketId) : null))
        .then(
          (phrase) => {
            if (live) setKept(phrase ? { noted: phrase.noted } : null);
          },
          () => {},
        );
      return () => {
        live = false;
      };
    }, [front, lastSyncedAt]),
  );
  return kept;
}

/** Whether Home shows the 12 words' banner, first, instead of any other. */
export function usePhraseBanner(): boolean {
  const kept = useKeptPhrase();
  const { state } = useRelaySync();
  return phraseBannerShows({ kept, syncState: state });
}

/**
 * Home's first banner (home.md § Banners): as the other banners, quiet on
 * `surfaceContainerLow`, with `key`, and no close: it stays until the words
 * are checked. Home shows it when `usePhraseBanner()` says so.
 */
export function PhraseBanner(): ReactNode {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel={`${C.bannerTitle}. ${C.bannerBody}`}
      style={[styles.banner, { backgroundColor: colors.surfaceContainerLow }]}
    >
      <View style={styles.bannerTop}>
        <View style={styles.bannerIcon}>
          <Icon name="key" color={colors.onSurfaceVariant} />
        </View>
        <View style={styles.bannerText}>
          <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
            {C.bannerTitle}
          </Text>
          <Text
            style={[
              textStyle("bodyMedium"),
              { color: colors.onSurfaceVariant },
            ]}
          >
            {C.bannerBody}
          </Text>
        </View>
      </View>
      <View style={styles.bannerAction}>
        <Button
          variant="text"
          label={C.bannerAction}
          onPress={() => router.push("/phrase")}
        />
      </View>
    </View>
  );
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
  useEffect(() => {
    keysApi.me().then(
      (me) => setCount(me.devices.filter((d) => d.revokedAt === null).length),
      () => {},
    );
  }, []);
  return (
    <SettingsRow
      icon="devices"
      label={C.devicesTitle}
      value={count === null ? undefined : String(count)}
      onPress={() => router.push("/devices")}
    />
  );
}

/** What a refused or failed change of the words says (a snackbar). */
function changeWordsNote(error: unknown): string {
  if (error instanceof WordsChangedElsewhereError) return error.message;
  if (error instanceof ApiError && error.status !== 0) return error.message;
  return C.online;
}

/**
 * _Changer mes mots de récupération_: its dialog, then the new words
 * (hidden first, then the three words typed back) once their envelope is
 * on the relay. A change left pending goes up again when Réglages shows;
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
  // This phone is the data home (sync off): the switch, off, and the
  // backup file (device-safety's row); no devices, no words to show.
  if (status.state === "local") {
    return (
      <SettingsSection title={C.syncTitle}>
        <SyncSwitchRow on={false} meta="" />
        <BackupRows />
      </SettingsSection>
    );
  }
  return (
    <SettingsSection title={C.syncTitle}>
      <SyncSwitchRow
        on
        meta={syncStatusMeta(status.state, status.outbox)}
        note={status.quarantine > 0 ? quarantineLine(status.quarantine) : null}
      />
      <DevicesSection />
      {kept ? (
        <SettingsRow
          icon="key"
          label={C.wordsRow}
          value={kept.noted ? C.wordsChecked : C.wordsNotNoted}
          onPress={() => router.push("/phrase")}
        />
      ) : null}
      <SettingsRow
        icon="key"
        label={C.changeWords}
        busy={words.busy}
        onPress={words.ask}
      />
      {words.asking ? (
        <ChangeWordsDialog onChange={words.change} onClose={words.close} />
      ) : null}
    </SettingsSection>
  );
}

// Home's banner measures (ui/home/HomeChrome.tsx).
const styles = StyleSheet.create({
  banner: {
    marginHorizontal: space[4],
    marginTop: space[2],
    borderRadius: corner.large,
    paddingStart: space[4],
    paddingEnd: space[2],
    paddingVertical: space[3],
    minHeight: size.listTwoLine,
  },
  bannerTop: { flexDirection: "row", alignItems: "flex-start", gap: space[4] },
  bannerIcon: { paddingTop: space[2] },
  bannerText: { flex: 1, paddingTop: space[2], gap: space[1] },
  bannerAction: { alignItems: "flex-end" },
});
